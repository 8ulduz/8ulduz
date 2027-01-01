"""Video oxucusu. Nə sayt dövrəsi, nə şəbəkə, nə də dərc üçün açar lazımdır."""
import contextlib
import datetime as dt
import gzip
import importlib.util
import io
import json
from pathlib import Path
import threading
import time
import unittest
from unittest.mock import patch
import urllib.error

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("yerli_lent", ROOT / ".github/scripts/v2/yerli_lent.py")
worker = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(worker)
NOW = dt.datetime.fromisoformat("2025-12-16T09:38:30+04:00")
FEEDS = {row[0]: row for row in worker.U.AZ_FEEDS}
ROW = FEEDS["Qafqazinfo"]
LINK = "https://www.qafqazinfo.az/news/detail/ramanada-mercedesler-toqqusdu-video-532149"


def item(pub="Tue, 16 Dec 2025 09:38:00 +0400", url=LINK, title="Ramanada “Mercedes”lər toqquşdu"):
    return f"<item><title>{title}</title><link>{url}</link><pubDate>{pub}</pubDate></item>"


def feed(*items):
    return ("<rss><channel>" + "".join(items) + "</channel></rss>").encode()


class YerliLentTest(unittest.TestCase):
    def test_coverage_and_skip(self):
        tv = json.loads(worker.TV.read_text(encoding="utf-8"))["tv"]
        direct = {m["lent"].replace("https://www.", "https://") for m in tv}
        expected = [r for r in worker.U.AZ_FEEDS if r[1].replace("https://www.", "https://") not in direct]
        self.assertEqual(worker.feeds([]), expected)
        self.assertNotIn(FEEDS["Aznews.az"], worker.feeds([]))
        self.assertEqual(worker.feed_key("https://www.aznews.az/rss/"), worker.feed_key("https://aznews.az/rss/"))
        self.assertNotEqual(worker.feed_key("https://video.azertag.az/"), worker.feed_key("https://azertag.az/"))
        self.assertNotEqual(worker.feed_key("https://www.aznews.az/rss/"), worker.feed_key("https://aznews.az/"))
        skip = [expected[0][0], expected[1][1]]
        self.assertEqual(worker.feeds(skip), expected[2:])
        self.assertFalse(worker.allowed("Reuters", "https://www.reuters.com/"))

    def test_full_feed_old_first_and_url_hint(self):
        raw = feed(*[item("2020-01-01T01:02:03Z", LINK[:-6] + str(600000 + i)) for i in range(150)],
                   item(), item(url=LINK.replace("video-532149", "532150")))
        status, items = worker.parse(ROW, raw, NOW)
        self.assertEqual(status, "ok")
        self.assertEqual([i["video"] for i in items], [True, False])
        self.assertEqual(items[0]["publishedAt"], "2025-12-16T05:38:00Z")
        self.assertEqual(items[0]["sourceUrl"], LINK)
        self.assertEqual(set(items[0]), set("source id title summary lang category sourceUrl publishedAt video".split()))

    def test_time_window_and_original_date(self):
        for pub in ("", "2025-12-16", "?", "2025-12-16T09:38:31+04:00", "2025-12-16T09:28:29+04:00"):
            self.assertEqual(worker.parse(ROW, feed(item(pub)), NOW), ("ok", []))
        for clock in ("09:34:30", "09:34:29", "09:30:00", "09:28:30"):
            pub = f"2025-12-16T{clock}+04:00"
            old = worker.parse(ROW, feed(item(pub)), NOW)[1]
            self.assertEqual(len(old), 1)
            self.assertEqual(dt.datetime.fromisoformat(old[0]["publishedAt"].replace("Z", "+00:00")),
                             dt.datetime.fromisoformat(pub))
        self.assertEqual(worker.parse(ROW, feed(item(), item("2025-12-16T08:00:00+04:00",
                        LINK.replace("ramanada", "bakida"))), NOW), ("ok", []))
        modified = item().replace("pubDate", "updated")
        self.assertEqual(worker.parse(ROW, feed(modified), NOW), ("ok", []))
        self.assertFalse(worker.strict_date("16 dekabr 2025"))
        self.assertFalse(worker.strict_date("16 səhv 2025, 09:38"))
        self.assertFalse(worker.strict_date("09:38"))

    def test_regional_html(self):
        raw = """<li id="feed-10000673" data-feed-item>
          <time datetime="2025-12-16T09:38:16+04:00">09:38</time><h3>
          <a href="https://naxcivanxeberleri.az/bloq/azerbaycan-nefti-ucuzlasib-10000673">
          Azərbaycan nefti ucuzlaşıb</a></h3></li>""".encode()
        status, items = worker.parse(FEEDS["Naxçıvan Xəbərləri"], raw, NOW)
        self.assertEqual(status, "ok")
        self.assertEqual(items[0]["publishedAt"], "2025-12-16T05:38:16Z")

    def test_publication_policy(self):
        for url in ("https://www.qafqazinfo.az.example/news", "https://apa.az/xeber/1",
                    "https://secret@www.qafqazinfo.az/news", "https://qafqazinfo.az:7999/news", ROW[1]):
            self.assertEqual(worker.parse(ROW, feed(item(url=url)), NOW), ("ok", []))
        self.assertEqual(worker.parse(ROW, feed(item(title="AXCP barədə Bakıda xəbər yayıldı")), NOW), ("ok", []))
        with patch.object(worker.content_policy, "enforce", return_value=([], {})) as gate:
            self.assertEqual(worker.parse(ROW, feed(item()), NOW), ("ok", []))
            gate.assert_called_once()

    def test_no_retry_or_cross_source_redirect(self):
        for code, target, expected in [(403, "", "icaze"), (429, "", "limit"), (500, "", "xeta"),
                                        (302, "https://apa.az/rss", "icaze"),
                                        (301, "http://qafqazinfo.az/rss", "icaze")]:
            error = urllib.error.HTTPError(ROW[1], code, "private", {"Location": target}, None)
            with patch.object(worker.OPENER, "open", side_effect=error) as request:
                self.assertEqual(worker.download(*ROW, time.monotonic() + 4), (expected, b""))
                request.assert_called_once()
                req = request.call_args.args[0]
                self.assertEqual(set(req.headers), {"User-agent", "Accept-encoding"})

    def test_bounded_response_and_output(self):
        body = io.BytesIO(gzip.compress(b"a" * (worker.MAX_BYTES + 1)))
        body.headers = {"Content-Encoding": "gzip"}
        with patch.object(worker.OPENER, "open", return_value=body):
            self.assertEqual(worker.download(*ROW, time.monotonic() + 4), ("format", b""))
        raw = feed(item()) + b" " * worker.MAX_BYTES
        body = io.BytesIO(gzip.compress(raw))
        body.headers = {"Content-Encoding": "gzip"}
        with patch.object(worker.OPENER, "open", return_value=body):
            self.assertEqual(worker.download(*FEEDS["Zim.az"][:2], time.monotonic() + 4), ("ok", raw))
        many = feed(*(item(url=LINK[:-6] + str(800000 + n)) for n in range(20)))
        self.assertEqual(len(worker.parse(ROW, many, NOW)[1]), worker.MAX_ROWS)
        self.assertEqual(worker.parse(ROW, b"<html></html>", NOW), ("format", []))

    def test_last_feed_does_not_wait_for_twenty_slow_sources(self):
        rows = worker.feeds([])[:24]
        last_started = threading.Event()

        def fake(source, url, until):
            if source == rows[-1][0]:
                last_started.set()
            if not last_started.wait(timeout=6):
                raise TimeoutError
            return "ok", feed(item())

        out = io.StringIO()
        with patch.object(worker, "feeds", return_value=rows), patch.object(worker, "START", time.monotonic()), \
             patch.object(worker, "download", side_effect=fake), contextlib.redirect_stdout(out):
            worker.main({"now": NOW.timestamp() * 1000})
        records = [json.loads(line) for line in out.getvalue().splitlines()]
        self.assertEqual({r["ad"] for r in records}, {r[0] for r in rows})
        self.assertTrue(all(r["hal"] == "ok" and r["ms"] >= 0 for r in records))

    def test_response_time_keeps_new_publication_without_refreshing_old(self):
        raw = feed(item("2025-12-16T09:38:31+04:00"),
                   item("2025-12-16T09:34:31+04:00", LINK.replace("532149", "532148")),
                   item("2025-12-16T09:28:31+04:00", LINK.replace("532149", "532147")))
        with patch.object(worker, "download", return_value=("ok", raw)), patch.object(worker, "START", 100), \
             patch.object(worker.time, "monotonic", side_effect=[100, 102, 102]):
            record = worker.scan(ROW, NOW, 104)
        self.assertEqual(record["ms"], 2000)
        self.assertEqual([a["publishedAt"] for a in record["meqaleler"]],
                         ["2025-12-16T05:38:31Z", "2025-12-16T05:34:31Z"])
        with patch.object(worker, "download", return_value=("ok", raw)), patch.object(worker, "START", 100), \
             patch.object(worker.time, "monotonic", side_effect=[100, 105, 105]):
            late = worker.scan(ROW, NOW, 104)
        self.assertEqual(late["hal"], "vaxt")
        self.assertEqual(late["meqaleler"], [])

    def test_ndjson_every_source_even_on_error(self):
        def fake(source, url, until):
            if source == ROW[0]:
                return "ok", feed(item())
            raise TimeoutError("secret")

        out = io.StringIO()
        with patch.object(worker, "feeds", return_value=[ROW, FEEDS["Report"]]), \
             patch.object(worker, "download", side_effect=fake), patch.object(worker, "START", time.monotonic()), \
             contextlib.redirect_stdout(out):
            worker.main({"now": NOW.timestamp() * 1000})
        self.assertNotIn("secret", out.getvalue())
        rows = [json.loads(s) for s in out.getvalue().splitlines()]
        self.assertEqual(len(rows), 2)
        self.assertEqual({r["ad"]: r["hal"] for r in rows}, {ROW[0]: "ok", "Report": "vaxt"})
        for r in rows:
            self.assertEqual(set(r), {"ad", "hal", "ms", "meqaleler"})


if __name__ == "__main__":
    unittest.main()
