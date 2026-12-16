import unittest

import updater


CULFA = "https://culfa-ih.gov.az/xeberler"
NAXCIVAN = "https://naxcivanxeberleri.az/"


def culfa(day="14.12.2025", slug="seyyar-qebul-elan-edildi"):
    return f"""<div class="blog-post my-3">
        <div class="blog-post_img"><img src="https://culfa-ih.gov.az/storage/xeber-blogs/2025/qebul.jpg" /></div>
        <div class="blog-post_info">
          <h1 class="blog-post_title">Culfada 16 dekabr 2025-ci il üçün qəbul elan edildi</h1>
          <p class="blog-post_text">Görüş 22 dekabr 2025-ci ildə keçiriləcək.</p>
          <!--<div class="blog-post_date">
          <span><i class="fa-solid fa-calendar-days"></i> {day}</span>
          </div>-->
          <a href="https://culfa-ih.gov.az/{slug}" class="blog-post_cta">Ətraflı</a>
        </div></div>"""


def naxcivan(stamp="2025-12-16T09:30:16+04:00", num="10000673"):
    return f"""<li id="feed-{num}" data-feed-item data-day="Bu gün" data-media="1">
        <time datetime="{stamp}" title="16 dekabr 2025, 09:30">09:30</time>
        <span class="label label-media">Foto</span>
        <h3 class="mt-1">
        <a href="{NAXCIVAN}bloq/azerbaycan-nefti-ucuzlasib-{num}" class="title-link stretched-link">
          Azərbaycan nefti ucuzlaşıb <span class="text-accent-fg">- FOTO</span>
        </a></h3>
        <img
        src="{NAXCIVAN}img/blog/neft.jpg"
        alt="">
        </li>"""


class YerliMenbeTest(unittest.TestCase):
    def test_culfa_keeps_own_date_separate_from_event(self):
        read = updater.PAGE_PARSERS[CULFA]
        rows = read('<a href="https://culfa-ih.gov.az/video">VİDEO QALEREYA</a>' + culfa() * 2)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["link"], "https://culfa-ih.gov.az/seyyar-qebul-elan-edildi")
        self.assertEqual(rows[0]["title"], "Culfada 16 dekabr 2025-ci il üçün qəbul elan edildi")
        self.assertEqual(rows[0]["pubDate"], "2025-12-13T20:00:00+00:00")
        self.assertFalse(updater.is_video(rows[0]))

    def test_culfa_refuses_incomplete_or_unrelated_cards(self):
        read = updater.PAGE_PARSERS[CULFA]
        invalid = (culfa(day="") + culfa(day="31.02.2025") + culfa(day="31.12.2099") +
                   culfa().replace("blog-post_title", "other") +
                   culfa().replace("culfa-ih.gov.az/", "culfa-ih.gov.az.example/") +
                   culfa(slug="xeberler?page=2") + culfa().replace("blog-post_cta", "menu"))
        self.assertEqual(read(invalid), [])
        self.assertEqual([r["link"] for r in read(invalid + culfa(slug="yeni-xeber"))],
                         ["https://culfa-ih.gov.az/yeni-xeber"])

    def test_naxcivan_uses_first_time_and_ignores_ticker_and_photo_flag(self):
        read = updater.PAGE_PARSERS[NAXCIVAN]
        ticker = '<a data-ticker-item href="https://naxcivanxeberleri.az/bloq/ilk-xeber-1024">Başqa xəbər</a>'
        rows = read(ticker + naxcivan("2025-12-16T10:00:00+04:00") + naxcivan())
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["title"], "Azərbaycan nefti ucuzlaşıb - FOTO")
        self.assertEqual(rows[0]["pubDate"], "2025-12-16T05:30:16+00:00")
        self.assertEqual(rows[0]["image"], NAXCIVAN+"img/blog/neft.jpg")
        self.assertFalse(updater.is_video(rows[0]))

    def test_naxcivan_checks_date_article_id_and_host(self):
        read = updater.PAGE_PARSERS[NAXCIVAN]
        invalid = (naxcivan("") + naxcivan("2099-12-16T00:29:00+04:00") +
                   naxcivan("2025-02-31T09:00:01+04:00") + naxcivan("2025-12-16T09:00:00") +
                   naxcivan().replace('id="feed-10000673"', 'id="feed-10000672"') +
                   naxcivan().replace("naxcivanxeberleri.az/", "naxcivanxeberleri.az.example/") +
                   naxcivan().replace("/bloq/", "/kateqoriya/"))
        self.assertEqual(read(invalid), [])
        self.assertEqual(len(read(invalid + naxcivan())), 1)
        self.assertIsNone(read(naxcivan().replace(NAXCIVAN+"img/", "https://example.org/img/"))[0]["image"])

    def test_qol_az_uses_source_https_endpoint_without_http_redirect(self):
        rows = [s for s in updater.FEEDS if s[0] == "Qol.az"]
        self.assertEqual(rows, [("Qol.az", "https://qol.az/rss/", "az", "İdman")])
        self.assertTrue(updater.content_policy.source_allowed("Qol.az", rows[0][1]))
