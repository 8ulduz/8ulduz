"""oz_tixac: pik saat tıxac bülletenləri (sahib, 2026-11-14: «2 öz xəbərimizi geniş edək», «səkkiz əsas yol üzrə»)."""
import datetime
import json
import pathlib
import sys
import unittest
from unittest.mock import patch

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import oz_derc  # noqa: E402
import oz_tixac as ot  # noqa: E402
import oz_xeber as ox  # noqa: E402

BAKU = ot.BAKU
WATCH = ["Moskva prospekti", "Heydər Əliyev prospekti", "Ziya Bünyadov prospekti", "Tbilisi prospekti", "Babək prospekti",
         "Neftçilər prospekti", "Binəqədi şosesi", "Koroğlu Rəhimov küçəsi"]


def at(day, h, m):
    return datetime.datetime(day.year, day.month, day.day, h, m, tzinfo=BAKU)


def snaps_for(day, h0, h1, jam=None, extra=0, incident_at=None):
    """h0:00–h1:00 arası hər 6 dəqiqə; jam: (ad, başlanğıc dəqiqə, son dəqiqə, km)."""
    out, t = [], at(day, h0, 0)
    while t <= at(day, h1, 0):
        mins = (t - at(day, h0, 0)).seconds // 60
        w = []
        for name in WATCH:
            level, km = "serbest", "0,0"
            if jam and name == jam[0] and jam[1] <= mins <= jam[2]:
                level, km = "tixac", jam[3]
            w.append([name, level, km])
        hot = jam and jam[1] <= mins <= jam[2]
        out.append({"t": int(t.timestamp() * 1000), "r": [["simal", 40 + (15 if hot else 0) + extra, 38], ["aeroport", 41 + extra, 39],
                                                          ["qerb", 30 + extra, 28], ["cenub", 35 + extra, 33]],
                    "s": [], "w": w, "i": ["Qəza: Babək prospekti."] if incident_at and mins == incident_at else []})
        t += datetime.timedelta(minutes=6)
    return out


class Fetch:
    def __init__(self, snaps):
        self.doc, self.calls = json.dumps({"snaps": snaps}).encode("utf-8"), 0

    def __call__(self, url, *a, **k):
        self.calls += 1
        assert url.startswith(ot.TARIX_URL)
        return self.doc


class BulletinTest(unittest.TestCase):
    MON = datetime.date(2026, 11, 16)

    def data(self):
        y = self.MON - datetime.timedelta(days=1)
        return snaps_for(y, 7, 9) + snaps_for(self.MON, 7, 9, jam=("Moskva prospekti", 30, 90, "2,4"), extra=3, incident_at=42)

    def test_morning_bulletin_names_the_worst_road_lists_all_eight_and_compares_with_yesterday(self):
        f = Fetch(self.data())
        got = ot.items(None, at(self.MON, 8, 50), fetch=f)
        self.assertEqual(f.calls, 1)
        self.assertEqual(len(got), 1)
        b = got[0]
        self.assertEqual(b["key"], "tixac-seher-2026-11-16"); self.assertTrue(b["worth"], b.get("why"))
        self.assertEqual(b["title"], "Səhər pik saatı: Bakıda Moskva prospekti tıxacdadır")
        self.assertLessEqual(len(b["title"]), ot.TITLE_MAX)
        self.assertIn("Moskva prospekti üzərində olub: təxminən 2,4 km, təxminən", b["lead"])
        self.assertIn("saat 07:00–08:45 arası şəhərə doğru", b["lead"])
        body = "\n".join(b["body"])
        for name in WATCH:
            self.assertIn(name + ":", body, "səkkiz yolun hamısı")
        self.assertIn("Moskva prospekti: indi hərəkət sərbəstdir; pik ərzində tıxac, təxminən 6", body)
        self.assertIn("Bakı–Sumqayıt yolundan Tbilisi prospektinə: indi 43 dəq, adi halda 38 dəq; ən uzunu 58 dəq (saat 07:30)", body)
        self.assertIn("Qəza: Babək prospekti.", body)
        self.assertIn("Dünənin eyni saatları ilə müqayisədə marşrutlar orta hesabla", body)
        self.assertIn("rəsmi məlumat deyil", body)
        self.assertNotIn("vtomatik", "\n".join([b["title"], b["lead"], b["credit"], body]), "sahib 2026-11-14: «avtomatik» sözü yazılmır")
        self.assertEqual(b["link"], ot.PAGE); self.assertEqual(oz_derc.BOLME_NOV[b["kind"]], "cemiyyet")
        self.assertFalse(ox.needs_owner("\n".join([b["title"], b["lead"], *b["body"]])), "«Heydər Əliyev prospekti» küçə adıdır, rəhbərlik qaydasına düşmür")

    def test_busy_hour_time_is_not_the_quiet_time_or_the_duration_of_a_jam(self):
        today = snaps_for(self.MON, 7, 9, jam=("Moskva prospekti", 0, 120, "2,4"))
        for snap in today:
            snap["dir"] = "in"
            snap["r"] = [["simal", 41, 39]]
            snap["times"] = {"simal": [2431, 2311, 1109]}
        body = "\n".join(ot.items(None, at(self.MON, 8, 50), fetch=Fetch(today))[0]["body"])
        self.assertIn("indi 41 dəq, adi halda 39 dəq, sakit vaxtda 18 dəq", body)
        self.assertIn("sakit vaxtla müqayisədə təxminən 22 dəq çox", body, "fərq saniyələrdən hesablanır")
        self.assertIn("pik ərzində ümumilikdə təxminən 105 dəq tıxac qeydə alınıb", body)
        self.assertIn("saat 03:30-a aid Mapbox proqnozu", body)
        self.assertNotIn("2 dəq gecikmə", body)
        self.assertNotIn("Dünənin", body)

    def test_only_paired_route_times_in_matching_directions_and_clock_windows_are_compared(self):
        yesterday = snaps_for(self.MON - datetime.timedelta(days=1), 7, 9)
        today = snaps_for(self.MON, 7, 9)
        for i, (a, b) in enumerate(zip(today, yesterday)):
            a["r"] = [["simal", 41, 39], ["aeroport", 85, 30]]
            b["r"] = [["simal", 30, 11], ["qerb", 6, 5]]
            a["times"] = {"simal": [2431, 2311, 1109]}
            b["times"] = {"simal": [1829, 665, None]}
            if i < 4:
                b["dir"] = "out"
                b["times"]["simal"][0] = 3600
            if i >= 18:
                a["times"]["simal"][0] = 5700
        body = "\n".join(ot.items(None, at(self.MON, 9, 5), fetch=Fetch(yesterday + today))[0]["body"])
        self.assertIn("saat 09:00 ölçüsünə əsaslanır", body)
        self.assertIn("indi 95 dəq", body)
        self.assertIn("marşrutlar orta hesabla təxminən 10 dəqiqə çox vaxt aparıb", body)
        self.assertIn("eyni istiqamətdə ölçülən 1 marşrutu", body)
        self.assertNotIn("11 dəqiqə çox", body)

    def test_legacy_minutes_are_matched_by_route_without_subtracting_last_typical_time(self):
        yesterday = snaps_for(self.MON - datetime.timedelta(days=1), 7, 9)
        today = snaps_for(self.MON, 7, 9)
        for i, (a, b) in enumerate(zip(today, yesterday)):
            a["r"] = [["simal", 35, 50 - i], ["qerb", 80, 10]]
            b["r"] = [["simal", 40, 20 + i], ["cenub", 10, 9]]
        diff = ot._compare_times(today, yesterday, "in")
        self.assertIn("təxminən 5 dəqiqə az vaxt aparıb", diff)
        self.assertIn("1 marşrutu", diff)
        self.assertIsNone(ot._compare_times(today, yesterday, "out"))
        self.assertIsNone(ot._compare_times(today[:6], yesterday[6:], "in"))
        self.assertIsNone(ot._compare_times(today[:5] * 3, yesterday, "in"))
        for snap in yesterday:
            snap["r"] = [["cenub", 40, 16]]
        self.assertIsNone(ot._compare_times(today, yesterday, "in"))

    def test_missing_or_invalid_values_do_not_invent_an_estimate_or_hide_other_routes(self):
        today = snaps_for(self.MON, 7, 9)
        for snap in today:
            snap["r"] = [["simal", 82, 44], ["qerb", 34, 32], ["cenub", True, 7], None, ["aeroport"]]
            snap["times"] = {"simal": [None, 2800, 1000], "qerb": [1530, None, None],
                             "aeroport": [False, 7, 1], "cenub": ["səhv"]}
        body = "\n".join(ot.items(None, at(self.MON, 8, 50), fetch=Fetch(today))[0]["body"])
        self.assertIn("Binəqədidən Moskva prospekti ilə Ziya Bünyadov prospektinə: indi 26 dəq.", body)
        self.assertNotIn("82 dəq", body)
        self.assertNotIn("adi halda", body)
        self.assertNotIn("sakit vaxtda", body)
        self.assertNotRegex(body, r"None|nan|0 dəq gecikmə")

    def test_no_request_outside_the_window_or_after_publishing(self):
        f = Fetch(self.data())
        self.assertEqual(ot.items(None, at(self.MON, 8, 30), fetch=f), [])
        self.assertEqual(ot.items(None, at(self.MON, 12, 0), fetch=f), [])
        self.assertEqual(ot.items(None, at(self.MON, 8, 50), fetch=f, done={"tixac-seher-2026-11-16"}), [])
        self.assertEqual(f.calls, 0)

    def test_stale_or_thin_data_waits_then_gives_up_at_the_end_of_the_window(self):
        thin = snaps_for(self.MON, 7, 8)   # son ölçü 08:00
        self.assertEqual(ot.items(None, at(self.MON, 8, 50), fetch=Fetch(thin)), [], "ölçü təzə deyil: gözləyir")
        late = ot.items(None, at(self.MON, 9, 55), fetch=Fetch(thin))
        self.assertEqual([(i["key"], i["worth"]) for i in late], [("tixac-seher-2026-11-16", False)])

    def test_evening_and_weekend(self):
        mon_eve = snaps_for(self.MON, 17, 19, jam=("Heydər Əliyev prospekti", 0, 100, "3,1"))
        b = ot.items(None, at(self.MON, 18, 50), fetch=Fetch(mon_eve))[0]
        self.assertEqual(b["key"], "tixac-axsam-2026-11-16"); self.assertIn("şəhərdən çıxış", b["lead"])
        self.assertIn("Gənclikdən Heydər Əliyev prospekti ilə aeroport yoluna", "\n".join(b["body"]))
        self.assertTrue(b["worth"], b.get("why"))
        sat = datetime.date(2026, 11, 21)
        quiet = ot.items(None, at(sat, 8, 50), fetch=Fetch(snaps_for(sat, 7, 9)))[0]
        self.assertFalse(quiet["worth"]); self.assertEqual(quiet["why"], "həftə sonu, tıxac yoxdur")
        self.assertEqual(quiet["title"], "Səhər pik saatı: Bakının səkkiz əsas yolunda ciddi tıxac yoxdur")
        weekday_quiet = ot.items(None, at(self.MON, 8, 50), fetch=Fetch(snaps_for(self.MON, 7, 9)))[0]
        self.assertTrue(weekday_quiet["worth"], "iş günü «tıxac yoxdur» da xəbərdir")

    def test_citywide_bulletin_counts_streets_scores_districts_and_lists_the_longest_jams(self):
        snaps = snaps_for(self.MON, 7, 9, jam=("Moskva prospekti", 30, 90, "2,4"))
        for i, s in enumerate(snaps):
            s["n"] = [170 + i % 4, 0]
            s["z"] = [["Nərimanov", 6 if i < 10 else 8], ["Xəzər", 1]]
            s["s"] = [["Təbriz küçəsi", "şəhərə doğru", "sixtixac", "3,2"], ["Təbriz küçəsi", "şəhərdən çıxış", "tixac", "1,0"],
                      ["Füzuli küçəsi", "şəhərə doğru", "leng", "0,0"]] + ([["Mətbuat prospekti", "şəhərə doğru", "tixac", "1,4"]] if i < 5 else [])
        b = ot.items(None, at(self.MON, 8, 50), fetch=Fetch(snaps))[0]
        self.assertTrue(b["worth"], b.get("why"))
        self.assertEqual(b["title"], "Səhər pik saatı: Bakıda 2 küçədə tıxac olub, ən uzunu Təbriz küçəsi")
        self.assertIn("ölçülən 173 küçədən 2 küçədə tıxac olub. Ən uzun tıxac Təbriz küçəsi üzərindədir: təxminən 3,2 km, təxminən", b["lead"])
        body = "\n".join(b["body"])
        self.assertIn("Pik saatlarda rayonlar üzrə orta vəziyyət\nNərimanov rayonunda ölçülən yollarda sıx tıxac olub.\n"
                      "Xəzər rayonunda ölçülən yollarda hərəkət ləng olub.", body)
        self.assertNotRegex(body, r"balı|0[–-]10|/10")
        self.assertIn("Ən uzun tıxaclar:\nTəbriz küçəsi: təxminən 3,2 km, təxminən 105 dəq.", body, "iki istiqamət bir dəfə sayılır, 07:00–08:45 aralığı aşılmır")
        self.assertIn("Mətbuat prospekti: təxminən 1,4 km, təxminən 30 dəq.", body)
        self.assertNotIn("Füzuli küçəsi", body, "ləng küçə tıxac sayılmır")
        self.assertIn("Səkkiz əsas yolun vəziyyəti", body, "səkkiz yol da qalır")
        sat = datetime.date(2026, 11, 21)
        few = snaps_for(sat, 7, 9)
        for s in few:
            s["n"], s["s"] = [170, 1], [["Təbriz küçəsi", "şəhərə doğru", "tixac", "0,8"]]
        q = ot.items(None, at(sat, 8, 50), fetch=Fetch(few))[0]
        self.assertFalse(q["worth"], "həftə sonu 5-dən az küçədə tıxac: dərc olunmur")

    def test_network_error_returns_nothing(self):
        def broken(url, *a, **k):
            raise OSError("şəbəkə")
        self.assertEqual(ot.items(None, at(self.MON, 8, 50), fetch=broken), [])

    def test_wired_into_own_news(self):
        self.assertIn("oz_tixac", [n for n, _ in ox.FAZA3])
        self.assertEqual(oz_derc.QAYDA["oz_tixac"]["done"], "hamisi")
        self.assertEqual(oz_derc.ONCELIK["oz_tixac"][0], 3)
        self.assertIn("oz_tixac.py", (ROOT / ".github" / "scripts" / "pipeline.sh").read_text(encoding="utf-8"))
        js = (ROOT / ".github" / "scripts" / "tixac.cjs").read_text(encoding="utf-8")
        for name in WATCH:
            self.assertIn(f'"{name}"', js, "bülletenin səkkiz yolu ölçünün WATCH siyahısındadır")


class WeeklyTest(unittest.TestCase):
    """Şənbə 10:00: «Həftənin ən tıxaclı küçəsi» (hafta.json, iş günləri)."""
    SAT = datetime.date(2026, 11, 21)

    def doc(self, days=5, n=78):
        out = {}
        for i in range(days):
            d = datetime.date(2026, 11, 16 + i)
            out[d.isoformat()] = {"n": n, "s": {}, "m": {"Təbriz küçəsi": 120 + 10 * i, "Moskva prospekti": 90, "Dalan": 20 if i == 0 else 0},
                                  "k": {"Təbriz küçəsi": 3.2, "Moskva prospekti": 2.4}, "z": {"Nərimanov": 3 * n, "Xəzər": n // 2}}
        out["2026-11-16"]["m"]["Moskva prospekti"] = 300   # bazar ertəsi ən ağır gün
        out["2026-11-15"] = {"n": 70, "s": {}, "m": {"Bazar küçəsi": 999}, "k": {}, "z": {}}  # bazar günü sayılmır
        return {"days": out}

    def fetch(self, doc):
        calls = []

        def f(url, *a, **k):
            calls.append(url)
            assert url.startswith(ot.HAFTA_URL) or url.startswith(ot.TARIX_URL)
            return json.dumps(doc if url.startswith(ot.HAFTA_URL) else {"snaps": []}).encode("utf-8")
        return f, calls

    def test_saturday_story(self):
        f, calls = self.fetch(self.doc())
        got = [i for i in ot.items(None, at(self.SAT, 10, 5), fetch=f) if i["key"].startswith("tixac-hefte")]
        self.assertEqual(len(got), 1)
        b = got[0]
        self.assertTrue(b["worth"], b.get("why")); self.assertEqual(b["key"], "tixac-hefte-2026-11-21"); self.assertEqual(b["slot"], "10:00")
        self.assertEqual(b["title"], "Həftənin ən tıxaclı küçəsi: Təbriz küçəsi, təxminən 11 saat 40 dəq tıxac")   # 120+130+…+160 = 700 dəq
        self.assertIn("16–20 noyabr iş günlərində Bakıda ən uzun tıxac Təbriz küçəsi üzərində olub: 5 gündə ümumilikdə təxminən 11 saat 40 dəq, ən uzun tıxac təxminən 3,2 km.", b["lead"])
        body = "\n".join(b["body"])
        self.assertIn("1. Təbriz küçəsi — təxminən 11 saat 40 dəq, ən uzunu təxminən 3,2 km.\n2. Moskva prospekti — təxminən 11 saat, ən uzunu təxminən 2,4 km.", body)
        self.assertNotIn("Dalan", body, "30 dəqiqədən az tıxac siyahıya düşmür"); self.assertNotIn("Bazar küçəsi", body, "bazar günü həftəyə daxil deyil")
        self.assertIn("İş günlərində rayonlar üzrə orta vəziyyət\nNərimanov rayonunda ölçülən yollarda hərəkət ləng olub.\n"
                      "Xəzər rayonunda ölçülən yollarda hərəkət ləng olub.", body)
        self.assertNotRegex(body, r"balı|0[–-]10|/10")
        self.assertIn("Ən ağır gün bazar ertəsi olub (16 noyabr), ən yüngülü", body)
        self.assertEqual(oz_derc.BOLME_NOV[b["kind"]], "cemiyyet")
        self.assertEqual(sum(u.startswith(ot.HAFTA_URL) for u in calls), 1)

    def test_only_saturday_window_once_and_needs_four_full_days(self):
        f, calls = self.fetch(self.doc())
        self.assertFalse([i for i in ot.items(None, at(self.SAT, 9, 55), fetch=f) if i["key"].startswith("tixac-hefte")])
        self.assertFalse([i for i in ot.items(None, at(self.SAT, 10, 5), fetch=f, done={"tixac-hefte-2026-11-21"}) if i["key"].startswith("tixac-hefte")])
        self.assertFalse([i for i in ot.items(None, at(datetime.date(2026, 11, 20), 10, 5), fetch=f) if i["key"].startswith("tixac-hefte")])
        self.assertFalse(any(u.startswith(ot.HAFTA_URL) for u in calls))
        thin = ot.weekly(self.doc(days=3), self.SAT)
        self.assertFalse(thin["worth"]); self.assertIn("3 iş günü", thin["why"])
        half = ot.weekly(self.doc(n=20), self.SAT)
        self.assertFalse(half["worth"], "yarımçıq günlər sayılmır")
        self.assertIsNone(ot.weekly(self.doc(), datetime.date(2026, 11, 22)))


class AlertTest(unittest.TestCase):
    """Pik saatdan kənar gözlənilməz böyük tıxac."""
    TUE = datetime.date(2026, 11, 17)

    def snaps(self, today, yesterday=()):
        """today/yesterday: [(saat, dəq, [küçə sətirləri])]."""
        out = []
        for d, rows in ((self.TUE - datetime.timedelta(days=1), yesterday), (self.TUE, today)):
            for h, m, s in rows:
                out.append({"t": int(at(d, h, m).timestamp() * 1000), "r": [], "w": [], "s": s,
                            "i": ["Qəza: Babək prospekti."] if s and h == 12 and m == 30 else []})
        return out

    def run_at(self, snaps, h, m, done=()):
        return ot.items(None, at(self.TUE, h, m), fetch=Fetch(snaps), done=set(done))

    BIG = ["Babək prospekti", "şəhərdən çıxış", "sixtixac", "2,6"]

    def base(self, now_rows=None, y_rows=None):
        today = [(11, 30, []), (12, 0, [self.BIG]), (12, 30, now_rows if now_rows is not None else [self.BIG, ["Təbriz küçəsi", "şəhərə doğru", "tixac", "1,1"]])]
        yesterday = [(12, 0, y_rows or []), (12, 30, y_rows or [])]
        return self.snaps(today, yesterday)

    def test_alert_for_an_unexpected_big_jam(self):
        got = self.run_at(self.base(), 12, 40)
        keys = [i["key"] for i in got]
        self.assertIn("tixac-ani-sorgu-2026-11-17-1230", keys)
        a = [i for i in got if i.get("worth")]
        self.assertEqual(len(a), 1)
        a = a[0]
        self.assertEqual(a["title"], "Bakıda gözlənilməz tıxac: Babək prospekti, 2,6 km")
        self.assertIn("saat 12:30 ölçüsündə Babək prospekti üzərində (şəhərdən çıxış) təxminən 2,6 km hissədə sıx tıxac var. Dünən bu saatlarda həmin istiqamətdə tıxac qeydə alınmayıb.", a["lead"])
        body = "\n".join(a["body"])
        self.assertIn("Tıxac ən azı 30 dəqiqədir davam edir (saat 12:00 ölçüsündən bəri).", body)
        self.assertIn("Bu yolda qeydə alınan hadisə: Qəza: Babək prospekti.", body)
        self.assertIn("Hazırda tıxac olan digər küçələr: Təbriz küçəsi (təxminən 1,1 km).", body)
        self.assertTrue(a["key"].startswith("tixac-ani-2026-11-17-x")); self.assertEqual(oz_derc.BOLME_NOV[a["kind"]], "cemiyyet")

    def test_no_alert_when_expected_small_new_or_peak(self):
        self.assertFalse([i for i in self.run_at(self.base(y_rows=[self.BIG]), 12, 40) if i.get("worth")], "dünən də var idi: gözlənilməz deyil")
        small = ["Babək prospekti", "şəhərdən çıxış", "tixac", "2,6"]
        self.assertFalse([i for i in self.run_at(self.base(now_rows=[small]), 12, 40) if i.get("worth")], "adi tıxac 3 km-dən qısa")
        once = self.snaps([(12, 0, []), (12, 30, [self.BIG])], [(12, 30, [])])
        self.assertFalse([i for i in self.run_at(once, 12, 40) if i.get("worth")], "bir ölçü azdır")
        self.assertEqual(self.run_at(self.base(), 18, 10), [], "pik saatda bülleten var, xəbərdarlıq yox")
        self.assertEqual(self.run_at(self.base(), 12, 35), [], "ölçüdən 8 dəqiqə keçməyib: sorğu yoxdur")
        self.assertEqual(self.run_at(self.base(), 12, 40, done={"tixac-ani-sorgu-2026-11-17-1230"}), [], "yarım saatda bir sorğu")
        self.assertFalse(self.run_at(self.snaps([(12, 0, [self.BIG]), (12, 30, [self.BIG])]), 12, 40)[1:], "dünənin ölçüsü yoxdur: «gözlənilməz» demirik")

    def test_alert_never_joins_opposite_directions_or_an_unmeasured_period(self):
        snapshots = self.base()
        snapshots[-2]["s"] = [[self.BIG[0], "şəhərə doğru", "sixtixac", "3,1"]]
        self.assertEqual(ot.alerts(snapshots, at(self.TUE, 12, 40), set()), [])
        snapshots = self.base()
        for snap in snapshots:
            snap["dir"] = "out" if ot._t(snap["t"]).date() == self.TUE else "in"
        self.assertEqual(ot.alerts(snapshots, at(self.TUE, 12, 40), set()), [])
        self.assertEqual(ot.alerts(self.base(), at(self.TUE, 12, 29), set()), [])

    def test_daily_limit_and_once_per_street(self):
        day = "tixac-ani-2026-11-17-x"
        self.assertFalse([i for i in self.run_at(self.base(), 12, 40, done={day + "a", day + "b"}) if i.get("worth")], "gündə ən çoxu 2")
        first = [i for i in self.run_at(self.base(), 12, 40) if i.get("worth")][0]
        self.assertFalse([i for i in self.run_at(self.base(), 12, 40, done={first["key"]}) if i.get("worth")], "eyni küçə gündə bir dəfə")


class StaticPageTest(unittest.TestCase):
    """«Tıxac-İndi» (bolme/tixac/): Google-un oxuduğu mətn — səkkiz yol və avtomatik xəbərlər; köhnə ölçü yazılmır."""

    def test_status_block(self):
        import updater
        now = datetime.datetime(2026, 11, 16, 5, 0, tzinfo=datetime.timezone.utc).timestamp()
        doc = {"updatedAt": "2026-11-16T04:54:00+00:00", "watch": [["Moskva prospekti", "tixac", "2,4"], ["Babək prospekti", "serbest", "0,0"]],
               "events": [{"t": int((now - 600) * 1000), "text": "Moskva prospekti (şəhərə doğru): tıxac, <b>2,4</b> km."}]}
        html = updater.tixac_status(doc, now)
        self.assertIn("<h2>Səkkiz əsas yolun vəziyyəti (08:54)</h2>", html)
        self.assertIn("<td>Moskva prospekti</td><td>tıxac</td><td>təxminən 2,4 km</td>", html)
        self.assertIn("<td>Babək prospekti</td><td>hərəkət sərbəstdir</td><td>Dəqiq uzunluq məlum deyil</td>", html)
        self.assertIn("08:50 — Moskva prospekti (şəhərə doğru): tıxac, &lt;b&gt;2,4&lt;/b&gt; km.", html, "mətn qaçırılır")
        self.assertEqual(updater.tixac_status(doc, now + 4 * 3600), "", "3 saatdan köhnə ölçü yazılmır")
        self.assertEqual(updater.tixac_status({}, now), "")
        self.assertIn(("tixac", "Tıxac-İndi"), [(s, l) for s, l, _ in updater.SERVICE_PAGES])
        self.assertNotIn("vtomatik", html, "sahib 2026-11-14: məlumatla bağlı «avtomatik» sözü yazılmır")
        self.assertNotIn("Rayonlar", html, "rayon ölçüsü yoxdursa cədvəl də yoxdur")
        rows = [["Nərimanov", 7, "3,1"], ["Xətai", 4, "1,1"], ["Yasamal", 3, "0,0"], ["Sabunçu", 0, "0,2"], ["Xəzər", 0, "0,0"]]
        city = updater.tixac_status({**doc, "rayons": rows, "counted": 173, "jammed": 17}, now)
        self.assertIn("<h2>Rayonlarda yol vəziyyəti (08:54)</h2><p>Bakıda 173 küçədə hərəkət ölçülüb. 17 küçədə tıxac var.</p>", city)
        self.assertIn("<td>Nərimanov</td><td>Ölçülən yollarda sıx tıxac var. Tıxaclı hissələrin ümumi uzunluğu təxminən 3,1 km-dir.</td>", city)
        self.assertIn("<td>Xətai</td><td>Ölçülən yollarda tıxac var.", city)
        self.assertIn("<td>Yasamal</td><td>Ölçülən yollarda hərəkət ləngdir.", city)
        self.assertIn("<td>Sabunçu</td><td>Ölçülən yollarda hərəkət ləngdir.", city, "bal yuvarlaqlaşsa da tıxac var")
        self.assertIn("Tıxaclı hissələrin ümumi uzunluğu təxminən 0,2 km-dir.", city)
        self.assertIn("<td>Xəzər</td><td>Ciddi tıxac qeydə alınmayıb.</td>", city)
        self.assertNotRegex(city, r"[Bb]al|0[–-]10|/10")
        self.assertLess(city.index("Rayonlar"), city.index("Səkkiz"))
        with patch.object(updater, "tixac_status", return_value=city):
            page = updater.service_body("tixac", [])
        self.assertIn('href="../../#/tixac">Yolların son vəziyyətinə baxın</a>', page)
        self.assertNotRegex(page, r"xəritə|Waze|Yandex")

    def test_watch_metres_and_staleness(self):
        import updater
        now = datetime.datetime(2026, 11, 16, 5, 0, tzinfo=datetime.timezone.utc)
        doc = {"updatedAt": now.isoformat(), "watch": [["A", "leng", "0,0"], ["B", "serbest", "0,0"], ["C", "?", "0,0"]],
               "watchMetres": {"A": 32, "B": 0, "C": None}, "rayons": [["Xətai", 5, "0,0"]],
               "districts": {"Xətai": {"jam": 0, "mod": 800, "known": 2000}}}
        html = updater.tixac_status(doc, now.timestamp() + 960)
        self.assertIn("Yeni ölçü yoxdur.", html)
        self.assertIn("Ölçülən yollarda tıxac yoxdur. 800 m boyunca hərəkət ləngdir.", html)
        self.assertIn("<td>hərəkət ləngdir</td><td>32 m</td>", html)
        self.assertIn("<td>hərəkət sərbəstdir</td><td>Tıxac yoxdur</td>", html)
        self.assertIn("<td>ölçülməyib</td><td>Ölçülməyib</td>", html)

    def test_district_metres(self):
        import updater
        now = datetime.datetime(2026, 11, 16, 5, 0, tzinfo=datetime.timezone.utc)
        doc = {"updatedAt": now.isoformat(), "rayons": [["Nəsimi", 7, "1,2"], ["Qaradağ", 0, "0,0"]],
               "districts": {"Nəsimi": {"known": 5000, "jam": 1200, "mod": 350}, "Qaradağ": {"known": 1999, "jam": 0, "mod": 0}}}
        html = updater.tixac_status(doc, now.timestamp())
        self.assertIn("tıxaclı hissələrin ümumi uzunluğu 1,2 km-dir.", html)
        self.assertIn("350 m boyunca hərəkət ləngdir.", html)
        self.assertNotIn("Qaradağ", html, "iki kilometrdən az məlumatla rayon üzrə nəticə çıxarılmır")


if __name__ == "__main__":
    unittest.main()
