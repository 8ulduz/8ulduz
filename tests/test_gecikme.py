"""Xəbərin aşkarlama gecikməsi (sahib 2026-12-06: «yeni xəbərlər 3-5 dəq olur»).

Sürətli dövrə hər yeni Azərbaycan xəbərinin gecikməsini şəbəkə sorğusu olmadan hesablayıb jurnala bir sətir yazır; gündəlik yoxlama
(.github/workflows/gecikme.yml) həmin sətirləri oxuyur. Saat qurşağını səhv yazan lentlər (Qol.az, 525.az, AzVision.az) Bakı vaxtı ilə oxunur.
"""
import contextlib
import datetime
import email.utils
import io
import json
import pathlib
import tempfile
import time
import unittest
from unittest.mock import patch

import updater

UTC = datetime.timezone.utc


def rss_date(dt):
    return email.utils.format_datetime(dt)


class FeedDateFixTest(unittest.TestCase):
    def test_wrong_offset_is_read_as_baku_clock(self):
        # Qol.az 2026-12-06 15:12 UTC (19:12 Bakı): ən təzə xəbər «18:55:00 +0500» — əslində Bakı vaxtı ilə 18:55 (17 dəqiqə əvvəl).
        fixed = updater.fix_feed_date("Qol.az", "Sun, 06 Dec 2026 18:55:00 +0500")
        self.assertEqual(updater._pub_dt(fixed), datetime.datetime(2026, 12, 6, 14, 55, tzinfo=UTC))
        self.assertEqual(updater.fix_feed_date("Qol.az", fixed), fixed, "təkrar çağırış saatı yenidən sürüşdürmür")
        # AzVision.az Bakı saatını «+0000» ilə yazır
        az = updater.fix_feed_date("AzVision.az", "Sun, 6 Dec 2026 19:11:54 +0000")
        self.assertEqual(updater._pub_dt(az), datetime.datetime(2026, 12, 6, 15, 11, 54, tzinfo=UTC))

    def test_other_sources_and_bad_dates_are_untouched(self):
        for pub in ("Sun, 06 Dec 2026 15:09:07 +0000", "Sun, 06 Dec 2026 17:12:00 +0300"):
            self.assertEqual(updater.fix_feed_date("Yenicag.az", pub), pub)
        self.assertEqual(updater.fix_feed_date("Qol.az", ""), "")
        self.assertIsNone(updater.fix_feed_date("Qol.az", None))
        self.assertEqual(updater.fix_feed_date("Qol.az", "dünən"), "dünən")


class FeedDelaysTest(unittest.TestCase):
    def setUp(self):
        self.now = float(int(time.time()))
        self.at = lambda s: datetime.datetime.fromtimestamp(self.now - s, UTC)

    def item(self, n, ago):
        return {"link": f"https://oxu.az/{n}", "title": f"x{n}", "pubDate": rss_date(self.at(ago))}

    def test_new_item_total_source_and_gap(self):
        old = {"url": "https://oxu.az/feed", "at": self.now - 60, "items": [self.item(1, 600)]}
        # 2: 40 s əvvəl yazılıb, əvvəlki sorğuda (60 s əvvəl) hələ tarixi gəlməmişdi → mənbə hissəsi 0
        # 3: 300 s əvvəl yazılıb, amma 60 s əvvəlki sorğuda lentdə yox idi → 240 s mənbənin RSS gecikməsi
        entry = {"url": "https://oxu.az/feed", "at": self.now, "items": [self.item(2, 40), self.item(3, 300)] + old["items"]}
        self.assertEqual(updater.feed_delays("Oxu.az", old, entry), [[40, 0, 60], [300, 240, 60]])

    def test_nothing_is_counted_without_a_comparable_previous_fetch(self):
        entry = {"url": "https://oxu.az/feed", "at": self.now, "items": [self.item(2, 40)]}
        self.assertEqual(updater.feed_delays("Oxu.az", {}, entry), [], "işin ilk dövrəsi")
        stale = {"url": "https://oxu.az/feed", "at": self.now - 3600, "items": [self.item(1, 4000)]}
        self.assertEqual(updater.feed_delays("Oxu.az", stale, entry), [], "uzun fasilə")
        moved = {"url": "https://t.me/s/x", "at": self.now - 60, "items": [self.item(1, 600)]}
        self.assertEqual(updater.feed_delays("Oxu.az", moved, entry), [], "ehtiyat lentdən birbaşa lentə keçid")
        same = {"url": "https://oxu.az/feed", "at": self.now - 60, "items": entry["items"]}
        self.assertEqual(updater.feed_delays("Oxu.az", same, dict(entry)), [], "304: siyahı eynidir")

    def test_old_future_and_undated_items_are_not_measured(self):
        old = {"url": "u", "at": self.now - 60, "items": [self.item(1, 600)]}
        entry = {"url": "u", "at": self.now, "items": [self.item(2, 2 * 86400), self.item(3, -3600), {"link": "https://oxu.az/4", "pubDate": ""}]}
        self.assertEqual(updater.feed_delays("Oxu.az", old, entry), [])

    def test_baku_clock_sources_are_measured_with_the_fixed_date(self):
        old = {"url": "u", "at": self.now - 60, "items": [self.item(1, 600)]}
        wall = datetime.datetime.fromtimestamp(self.now - 30, datetime.timezone(datetime.timedelta(hours=4)))
        pub = wall.replace(tzinfo=datetime.timezone(datetime.timedelta(hours=5))).strftime("%a, %d %b %Y %H:%M:%S +0500")
        entry = {"url": "u", "at": self.now, "items": [{"link": "https://qol.az/2", "pubDate": pub}]}
        [[total, src, gap]] = updater.feed_delays("Qol.az", old, entry)
        self.assertLess(abs(total - 30), 2, "düzəlişsiz 3630 s olardı")


class FeedUrlTest(unittest.TestCase):
    def test_anews_feed_is_not_behind_redirects(self):
        # 2026-12-06: https://anews.az/rss → 308 /rss/ → 308 /az/rss/ — hər dəqiqəlik sorğuya iki yönləndirmə (~0.9 s, 8 s həddində xəta).
        urls = [f[1] for f in updater.FEEDS if f[0] == "Anews.az"]
        self.assertEqual(urls, ["https://anews.az/az/rss/"])
        for f in updater.FEEDS:
            self.assertNotRegex(f[1], r"^https?://(www\.)?anews\.az/rss/?$", f"{f[0]}: yönləndirən köhnə ünvan")


class FastCycleDelayLogTest(unittest.TestCase):
    """Sürətli dövrə gecikməni jurnala yazır, şəbəkə sorğusu etmir (qırmızı xətt 1)."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = pathlib.Path(self.tmp.name)
        (root / "data").mkdir()
        names = {"OUT_DIR": root / "data", "OUT_FILE": root / "data" / "news.json", "STATUS_FILE": root / "data" / "status.json",
                 "SOURCES_FILE": root / "data" / "sources.json", "OG_FILE": root / "data" / "og.json", "DATES_FILE": root / "data" / "dates.json",
                 "LATEST_FILE": root / "data" / "latest.json", "LINK_HEALTH_FILE": root / ".cache" / "link_health.json", "FIRST_FILE": root / "data" / "first.json",
                 "CACHE_DIR": root / ".cache", "FEED_CACHE": root / ".cache" / "feeds.json", "SLOW_FEED_CACHE": root / ".cache" / "slow.json",
                 "OFFICIAL_CACHE": root / ".cache" / "official.json", "UNDATED_FILE": root / ".cache" / "undated.json", "RECENT_FILE": root / ".cache" / "recent.json",
                 "GNEWS_CACHE": root / ".cache" / "gnews.json", "GROUPS_FILE": root / ".cache" / "groups.json", "RELABEL_MARK": root / ".cache" / "relabeled",
                 "CHRONICLE_FILE": root / "data" / "zugulba.json", "NEWS_SITEMAP_FILE": root / "sitemap-news.xml"}
        self.patches = [patch.object(updater, key, value) for key, value in names.items()]
        for p in self.patches:
            p.start()

    def tearDown(self):
        for p in self.patches:
            p.stop()
        self.tmp.cleanup()

    def test_fast_cycle_logs_delays_of_new_items(self):
        feeds = [("APA", "https://apa.az/rss", "az", None), ("BBC News", "https://feeds.bbci.co.uk/x", "en", None)]
        now = datetime.datetime.now(UTC)
        first = [{"title": "Birinci xəbər uzun başlıq", "link": "https://apa.az/1", "description": "", "pubDate": rss_date(now - datetime.timedelta(minutes=20)), "author": "", "image": None}]
        fresh = {"title": "İkinci xəbər uzun başlıq", "link": "https://apa.az/2", "description": "", "pubDate": "", "author": "", "image": None}
        world = [{"title": "World news headline here", "link": "https://bbc.co.uk/2", "description": "", "pubDate": rss_date(now), "author": "", "image": None}]
        state = {"apa": first, "bbc": []}
        fetcher = lambda feed, old=None: {"items": state["apa"] if "apa" in feed[1] else state["bbc"], "url": feed[1], "at": time.time(), "err": None}
        no_network = AssertionError("sürətli dövrə şəbəkə sorğusu etmir")

        def cycle():
            out = io.StringIO()
            with patch.object(updater, "FEEDS", feeds), patch.object(updater, "fetch_feed_fast", fetcher), \
                    patch.object(updater, "official_items", lambda: ([], [])), patch.object(updater, "FAST_BUDGET_S", 0.5), \
                    patch.object(updater, "fetch", side_effect=no_network), patch("urllib.request.urlopen", side_effect=no_network), \
                    contextlib.redirect_stdout(out):
                updater.run_fast()
            return [line for line in out.getvalue().splitlines() if updater.DELAY_TAG in line]

        self.assertEqual(cycle(), [], "işin ilk dövrəsi: müqayisə yoxdur")
        # birinci sorğudan sonra yazılıb: gecikmənin hamısı bizim hissədir (mənbə hissəsi 0)
        fresh["pubDate"] = rss_date(datetime.datetime.now(UTC) + datetime.timedelta(seconds=1))  # RFC 822 saniyəni kəsir
        state["apa"], state["bbc"] = [fresh] + first, world
        [line] = cycle()
        doc = json.loads(line.split(updater.DELAY_TAG, 1)[1])
        self.assertEqual(list(doc), ["APA"], "yalnız Azərbaycan lentləri ölçülür")
        [[total, src, gap]] = doc["APA"]
        self.assertTrue(0 <= total <= 5, total)
        self.assertEqual(src, 0)
        self.assertEqual(cycle(), [], "dəyişməyən lent: yeni xəbər yoxdur")
        news = json.loads((pathlib.Path(self.tmp.name) / "data" / "news.json").read_text(encoding="utf-8"))["articles"]
        self.assertIn("https://apa.az/2", [a["sourceUrl"] for a in news])

    def test_qol_az_rows_get_the_baku_time(self):
        feeds = [("Qol.az", "https://www.qol.az/rss/", "az", "İdman")]
        wall = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=4))) - datetime.timedelta(minutes=5)
        pub = wall.strftime("%a, %d %b %Y %H:%M:%S +0500")
        items = [{"title": "Qarabağ növbəti oyuna hazırlaşır", "link": "https://www.qol.az/x/1", "description": "", "pubDate": pub, "author": "", "image": None}]
        fetcher = lambda feed, old=None: {"items": [dict(i) for i in items], "url": feed[1], "at": time.time(), "err": None}
        with patch.object(updater, "FEEDS", feeds), patch.object(updater, "fetch_feed_fast", fetcher), \
                patch.object(updater, "official_items", lambda: ([], [])), patch.object(updater, "FAST_BUDGET_S", 0.5), \
                contextlib.redirect_stdout(io.StringIO()):
            updater.run_fast()
        [row] = json.loads((pathlib.Path(self.tmp.name) / "data" / "news.json").read_text(encoding="utf-8"))["articles"]
        age = datetime.datetime.now(UTC) - datetime.datetime.fromisoformat(row["publishedAt"])
        self.assertLess(abs(age.total_seconds() - 300), 5, f"Bakı vaxtı ilə 5 dəqiqə əvvəl, düzəlişsiz 65 dəqiqə olardı: {row['publishedAt']}")


if __name__ == "__main__":
    unittest.main()
