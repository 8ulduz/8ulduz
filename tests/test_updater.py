import contextlib
import datetime
import inspect
import io
import json
import os
import pathlib
import re
import tempfile
import unittest
import urllib.error
from unittest.mock import patch

import updater


class ShareJumpTest(unittest.TestCase):
    """Facebook/WhatsApp keçidi: paylaşma səhifəsi sətri sessionStorage-a qoyur, sayt xəbəri gözləmədən açır (2026-11-07)."""
    def test_share_page_hands_the_row_to_the_site_and_jumps(self):
        a = {"id": "0123456789abcdef", "title": "Başlıq </script><b>", "summary": "Xülasə", "source": "APA", "sourceUrl": "https://apa.az/1",
             "category": "siyaset", "publishedAt": "2026-11-07T13:05:00+04:00", "lang": "az", "alts": [{"source": "Report", "sourceUrl": "https://report.az/1"}]}
        page = updater.share_page(a)
        m = re.search(r'<script>try\{sessionStorage\.setItem\("x:0123456789abcdef",(".*?")\)\}catch\(e\)\{\}location\.replace\(("[^"]+")\)</script>', page)
        self.assertTrue(m, page)
        self.assertNotIn("</script><b>", page, "başlıq skripti qıra bilmir")
        row = json.loads(json.loads(m.group(1).replace("<\\/", "</")))
        self.assertEqual((row["id"], row["source"], row["alts"][0]["source"]), ("0123456789abcdef", "APA", "Report"))
        self.assertEqual(json.loads(m.group(2)), "https://8ulduz.az/#/xeber/0123456789abcdef?b=siyaset&h=26110713")
        self.assertNotIn('http-equiv="refresh"', page, "Facebook robotu meta refresh-i izləyib baş səhifənin kartını götürürdü (2026-11-08)")
        self.assertIn('<link rel="canonical" href="https://8ulduz.az/x/0123456789abcdef" />', page, "canonical səhifənin özüdür, og:url ilə eyni")
        self.assertIn('og:title', page)


class RemovedSourceTest(unittest.TestCase):
    def test_removed_feed_and_retained_alternatives(self):
        self.assertFalse(any('azadliq.org' in feed[1] for feed in updater.FEEDS))
        articles = [{'source': 'Azadlıq', 'sourceUrl': 'https://www.azadliq.org/a/1'},
                    {'source': 'Other', 'sourceUrl': 'https://other.az/1', 'alts': [{'source': 'Azadlıq', 'sourceUrl': 'https://www.azadliq.org/a/1'}, {'source': 'Keep', 'sourceUrl': 'https://keep.az/1'}]}]
        clean = updater.prune_removed_sources(articles)
        self.assertEqual(len(clean), 1)
        self.assertEqual([a['source'] for a in clean[0]['alts']], ['Keep'])
        self.assertTrue(updater.removed_source({'sourceUrl': 'https://www.azadliq.org/a/2'}))
        self.assertFalse(updater.removed_source({'sourceUrl': 'https://azadliq.org.example.com/a/2'}))


class ZugulbaSelectTest(unittest.TestCase):
    """Sahib 2026-11-08: bayram günü eyni müraciət 30 saytdan gələndə Zuğulba 44 əvəzinə 40 göstərirdi (120-lik hədd təkrarlarla doldu)."""
    def row(self, i, hours, title):
        at = datetime.datetime(2026, 11, 8, 12, 0, tzinfo=datetime.timezone.utc) - datetime.timedelta(hours=hours)
        return {"id": str(i), "title": title, "category": "prezident", "source": f"S{i % 7}", "sourceUrl": f"https://s{i % 7}.az/{i}", "publishedAt": at.isoformat()}

    def test_a_flood_of_repeats_today_does_not_evict_earlier_days(self):
        now = datetime.datetime(2026, 11, 8, 12, 0, tzinfo=datetime.timezone.utc)
        today = [self.row(i, i % 10, "İlham Əliyev xalqa müraciət etdi" if i % 3 else f"Bugünkü fərqli xəbər {i}") for i in range(150)]
        older = [self.row(1000 + i, 30 + i * 6, f"Köhnə gün xəbəri {i // 2}") for i in range(60)]  # hər köhnə başlıq 2 saytdan
        kept = updater.select_prez(today + older, now)
        self.assertEqual(len(kept), updater.PREZ_KEEP)
        self.assertEqual(sum(1 for a in kept if int(a["id"]) < 1000), updater.PREZ_TODAY_MAX, "bugünkülər 90 ilə məhdudlaşır, təkrarı ilə")
        old_kept = [a for a in kept if int(a["id"]) >= 1000]
        self.assertEqual(len(old_kept), 30)
        self.assertEqual(len({a["title"] for a in old_kept}), 30, "köhnə günlərdən hər başlığın bir nüsxəsi")
        self.assertEqual([a["id"] for a in kept[:3]], ["0", "1", "2"], "sıra dəyişmir: ən yeni əvvəl")

    def test_a_quiet_day_keeps_everything_as_before(self):
        now = datetime.datetime(2026, 11, 8, 12, 0, tzinfo=datetime.timezone.utc)
        rows = [self.row(i, i * 5, f"Xəbər {i}") for i in range(50)]
        self.assertEqual(updater.select_prez(rows, now), rows)


class CategoriesTest(unittest.TestCase):
    def test_the_substring_shortcut_never_changes_a_keyword_match(self):
        """Sürət (kod auditi 2026-11-29): açar söz əvvəl mətndə alt-sətir kimi axtarılır, ifadə yalnız varsa işlədilir (updater._Word).
        Nəticə dəyişməməlidir: hər sözün ifadəsi sözün özünü hərfi daşıyır, bayraqsızdır; real lentdə və sərhəd nümunələrində
        qısa yol ilə tam ifadə eyni cavabı verir."""
        import re
        lists = [w for words in updater.CATEGORIES.values() for w in words]
        lists += [*updater.LEADERSHIP, *updater.NEGATIVE, *updater.OPPOSITION, *updater.PRESIDENT_STRONG, *updater.PRESIDENT_WEAK_EXTRA,
                  *updater.FOREIGN_MARKERS, *updater.SOCIAL_FOREIGN, *updater.PLACE_WORDS, *updater.IDMAN_WORDS, "abş", "abd", "bank", "банк", *updater._WORD_GUARD]
        words = sorted(set(lists))
        self.assertGreater(len(words), 500)
        import pathlib
        rows = updater.read_feed(pathlib.Path(__file__).resolve().parent.parent / "data" / "news.json")[:400]
        blobs = [updater.norm_az((a.get("title") or "") + " " + (a.get("summary") or "")) for a in rows]
        blobs += ["", "abş-nin birinci xanımı", "abşeron", "bankda", "banket", "davam edir", "dava", "kilometr", "selin qarşısı", "dolu yağdı", "doludur",
                  "qazaxıstan", "qazaxda", "şəkili", "şəkidə", "yığma komanda", "pul yığmaqla"]
        self.assertGreater(len(blobs), 100, "real lent oxunur")
        hits = 0
        for w in words:
            word = updater._rx(w)
            self.assertIs(type(word), updater._Word)
            self.assertEqual(word.lit, updater.norm_az(w))
            self.assertTrue(word.rx.pattern.startswith(r"(?<!\w)" + re.escape(word.lit)), w)
            self.assertFalse(word.rx.flags & re.IGNORECASE, "bayraqla hərfi söz zəruri şərt olmazdı")
            for blob in blobs:
                full = word.rx.search(blob) is not None
                hits += full
                self.assertEqual(word.search(blob) is not None, full, (w, blob[:80]))
        self.assertGreater(hits, 300, "müqayisə boş deyil: real lentdə yüzlərlə uyğunluq var")
        self.assertIsNone(updater._rx("dava").search("davam edir"))
        self.assertIsNotNone(updater._rx("dava").search("məhkəmədə dava"))

    def test_spectator_word_does_not_force_culture(self):
        self.assertEqual(updater.categorize('Qarabağ matçına 30 min tamaşaçı gəlib', 'futbol oyunu', 'az'), 'İdman')
        self.assertEqual(updater.categorize('Futbol tamaşaçıları oyunu izləyib', '', 'az'), 'İdman')
        self.assertEqual(updater.categorize('Yeni tamaşanın premyerası olacaq', '', 'az'), 'Mədəniyyət')

    def test_saving_money_is_not_the_national_team(self):
        # 2026-11-27, Nocomment.az: «pul yığmaqla» «yığma» (milli komanda) sayılırdı, xəbər İdman bölməsinin başına düşdü
        desc = 'Azərbaycanda orta aylıq əməkhaqqı ilə dolanan vətəndaşlar 50 il ərzində pul yığmaqla Bakıda mənzil sahibi ola bilərlər.'
        self.assertNotEqual(updater.categorize('Bu şəxslər Bakıda 50 ilə ev ala bilər', desc, 'az'), 'İdman')
        self.assertEqual(updater.categorize('Azərbaycan yığması medal sıralamasında birinci olub', '', 'az'), 'İdman')
        self.assertEqual(updater.categorize('Yığmamızın heyəti açıqlandı', '', 'az'), 'İdman')

    def test_title_topic_beats_incidental_region_and_digital_words(self):
        self.assertEqual(updater.categorize('Naxçıvan Dövlət Kukla Teatrının tamaşasının Bakı premyerası olacaq', '', 'az'), 'Mədəniyyət')
        self.assertEqual(updater.categorize('Media savadlılığı dini dözümsüzlüklə mübarizədə əsas vasitədir', 'Rəqəmsal mühit imkanlar yaradır', 'az'), 'Cəmiyyət')

    def test_turkish_company_revenue_is_economy(self):
        self.assertEqual(updater.label_for("Çimsa'dan 9 ayda 41,8 milyar TL gelir", "", "tr"), "İqtisadiyyat")

    def test_regions_section(self):
        self.assertEqual(updater.label_for("Gəncədə yeni park istifadəyə verilib", "", "az"), "Bölgələr")
        self.assertEqual(updater.label_for("Lənkəran rayonunda yol təmir olunur", "", "az"), "Bölgələr")
        self.assertEqual(updater.label_for("Qarabağ Sabahla heç-heçə etdi", "futbol", "az"), "İdman")
        self.assertEqual(updater.SLUGS["Bölgələr"], "bolgeler")

    def test_regions_are_only_azerbaijani_places(self):
        # Yer adı ölkə/başqa söz kimi davam edirsə uyğun deyil; hal şəkilçiləri ilə uyğundur
        self.assertNotEqual(updater.label_for("Tokayev Qazaxıstanı belə dəyişir", "", "az"), "Bölgələr")
        self.assertNotEqual(updater.label_for("Şəkildə görünən şəxs tapılıb", "", "az"), "Bölgələr")
        self.assertEqual(updater.label_for("Şəkidə yeni park istifadəyə verilib", "", "az"), "Bölgələr")
        self.assertEqual(updater.label_for("Qazaxın mərkəzində yeni park istifadəyə verilib", "", "az"), "Bölgələr")
        self.assertEqual(updater.label_for("Şuşaya gedən yolda yeni park istifadəyə verilib", "", "az"), "Bölgələr")
        # xarici mənbədə Bölgələr yoxdur
        self.assertNotEqual(updater.label_for("Naxçıvanda sərgi açılıb", "", "az", world=True), "Bölgələr")

    def test_azertag_regions_page_parser(self):
        html = ('<h1> REGİONLAR </h1><div class="latest-news"><div class="sa-post mid-post"><a href="/xeber/berdede_terror-4484583">'
                "<img data-src='/files/2026/3/1200x630/a.jpg?v=1' alt='Bərdədə terror qurbanlarının xatirəsi anılıb' class='lazyload'></a>"
                '<ul class="global-list"><li>28.10.2026 [14:19]</li></ul><h2 class="entry-title"><a href="/xeber/berdede_terror-4484583">x</a></h2>'
                '<div class="sa-post mid-post"><a href="/xeber/no_date-1"><img alt="Tarixsiz"></a><h2 class="entry-title"></h2>')
        items = updater.parse_azertag_regions(html)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["title"], "Bərdədə terror qurbanlarının xatirəsi anılıb")
        self.assertEqual(items[0]["link"], "https://azertag.az/xeber/berdede_terror-4484583")
        self.assertEqual(items[0]["pubDate"], "2026-10-28T14:19:00+04:00")
        self.assertTrue(items[0]["image"].startswith("https://azertag.az/files/"))

    def test_education_and_health_sections(self):
        self.assertEqual(updater.label_for("Məktəblərdə buraxılış imtahanının tarixi açıqlandı", "", "az"), "Təhsil")
        self.assertEqual(updater.label_for("Xəstəxanada yeni cərrahiyyə şöbəsi açılıb", "Həkimlər pasiyentləri qəbul edir.", "az"), "Səhiyyə")
        self.assertEqual(updater.SLUGS["Təhsil"], "tehsil")
        self.assertEqual(updater.SLUGS["Səhiyyə"], "heyat")

    def test_ai_news_is_technology(self):
        self.assertEqual(updater.label_for("Azərbaycanda süni intellekt üzrə milli dil modelləri hazırlanır", "", "az"), "Texnologiya")
        self.assertEqual(updater.SLUGS["Texnologiya"], "tehsil")

    def test_summary_is_shortened_at_a_word_boundary(self):
        s = updater._short("söz " * 100)
        self.assertTrue(s.endswith("…") and len(s) <= updater.SUMMARY_MAX + 1)
        self.assertEqual(updater._short("qısa"), "qısa")

    def test_raw_link_is_stripped_from_title(self):
        self.assertEqual(updater._plain("Harri Keyn mükafat qazanıb https://report.az/futbol/abc", title=True), "Harri Keyn mükafat qazanıb")


class StateSitesTest(unittest.TestCase):
    """RSS-siz iqtidar/dövlət saytları: Cross Media, Xalq qəzeti, Yeni Azərbaycan (HTML) və Baku TV (Google News sitemap)."""

    def test_crossmedia_listing_parser(self):
        page = ('<div class="category-card"><div class="img"><a href="https://crossmedia.az/az/article/114262">'
                '<img src="https://crossmedia.az/storage/news/2026_10_29/a.jpeg" alt="x"></a></div>'
                '<a href="https://crossmedia.az/az/article/114262"><div class="description"><p class="review">Cəmiyyət</p>'
                '<h3><strong>Bakıda Atatürkün heykəli ziyarət olunub</strong></h3><p class="date"><i></i><span>10:35 29.10.2026</span></p></div></a></div>'
                '<div class="category-card"><a href="https://crossmedia.az/az/article/114262"><h3>Təkrar</h3></a></div>'
                '<div class="category-card"><a href="https://crossmedia.az/az/article/114261"><h3>Şəkilsiz və saatsız</h3></a></div>')
        items = updater.parse_crossmedia(page)
        self.assertEqual([i["link"].rsplit("/", 1)[1] for i in items], ["114262", "114261"])
        self.assertEqual(items[0]["title"], "Bakıda Atatürkün heykəli ziyarət olunub")
        self.assertEqual(items[0]["pubDate"], "2026-10-29T10:35:00+04:00")
        self.assertEqual(items[0]["image"], "https://crossmedia.az/storage/news/2026_10_29/a.jpeg")
        self.assertEqual(items[1]["pubDate"], "")
        self.assertIsNone(items[1]["image"])

    def test_xalqqazeti_home_parser(self):
        page = ('<div class="rt-post-grid grid-meta"><div class="post-img"><a href="/az/resmi-xronika/286683-prezident-ilham-eliyev-icesco-nun">'
                '<img src="https://xalqqazeti.az/uploads/news/272156/1.jpg" alt="Prezident İlham Əliyev ICESCO-nun Baş direktorunu qəbul edib"></a></div>'
                '<div class="post-content"><h3 class="post-title"><a href="/az/resmi-xronika/286683-prezident-ilham-eliyev-icesco-nun">'
                'Prezident İlham Əliyev ICESCO-nun Baş direktorunu qəbul edib</a></h3><div class="post-meta"><ul><li><span class="rt-meta">'
                '<i class="far fa-calendar-alt icon"></i> 14:13 27.10.2026 </span></li></ul></div></div></div>'
                '<div class="rt-post-grid"><a href="/az/siyaset/">bölmə keçidi, xəbər deyil</a></div>')
        items = updater.parse_xalqqazeti(page)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["link"], "https://xalqqazeti.az/az/resmi-xronika/286683-prezident-ilham-eliyev-icesco-nun")
        self.assertEqual(items[0]["title"], "Prezident İlham Əliyev ICESCO-nun Baş direktorunu qəbul edib")
        self.assertEqual(items[0]["pubDate"], "2026-10-27T14:13:00+04:00")
        self.assertEqual(items[0]["image"], "https://xalqqazeti.az/uploads/news/272156/1.jpg")

    def test_reyting_feed_links_lead_to_the_real_article(self):
        fix = updater.fix_source_link
        self.assertEqual(fix("https://reyting.az/haber/sabah-hava-nec-olacaq-proqnoz-10715.html"), "https://reyting.az/xeber/sabah-hava-nec-olacaq-proqnoz-10715")
        self.assertEqual(fix("https://reyting.az/xeber/artiq-duz"), "https://reyting.az/xeber/artiq-duz")
        self.assertEqual(fix("https://apa.az/haber/x.html"), "https://apa.az/haber/x.html")
        self.assertEqual(fix(None), "")

    def test_yeniazerbaycan_home_parser_takes_time_from_image_stamp(self):
        page = ('<li><div class="news-post image-post"><img src="https://yeniazerbaycan.com/thumb/575/2026/20261029103456-1793251414390132569_1200x630.jpg" alt="">'
                '<div class="hover-box"><h2 style="font-size: 20px"><a\n       href="https://yeniazerbaycan.com/az/Gundem/mehriban-eliyeva-tebrik-edib-156131">'
                'Birinci vitse-prezident Mehriban Əliyeva Türkiyə xalqının Cümhuriyyət Bayramını təbrik edib</a></h2>'
                '<ul class="post-tags"><li>29-oktyabr-2026</li></ul></div></div></li>'
                '<li><div class="news-post image-post"><img src="https://yeniazerbaycan.com/thumb/575/2026/no-stamp.jpg"><h2><a href="https://yeniazerbaycan.com/az/gundem/mehriban-eliyeva-tebrik-edib-156131">Eyni yazı, kiçik hərflə</a></h2></div></li>'
                '<li><div class="news-post image-post"><h2><a href="https://yeniazerbaycan.com/az/elm/sagirdler-156058">Şagirdlərin elektron yerdəyişməsinə başlanılır</a></h2></div></li>')
        items = updater.parse_yeniazerbaycan(page)
        self.assertEqual(len(items), 2)
        self.assertEqual(items[0]["link"], "https://yeniazerbaycan.com/az/gundem/mehriban-eliyeva-tebrik-edib-156131")
        self.assertEqual(items[0]["pubDate"], "2026-10-29T10:34:56+04:00")
        self.assertTrue(items[0]["image"].endswith("_1200x630.jpg"))
        self.assertEqual(items[1]["pubDate"], "")  # vaxt yoxdur: updater səhifə/ilk görülmə qaydası ilə doldurur
        self.assertIsNone(items[1]["image"])

    def test_google_news_sitemap_is_read_as_a_feed(self):
        xml = ('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
               'xmlns:news="http://www.google.com/schemas/sitemap-news/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">'
               '<url><loc>https://baku.tv/siyaset/prezident-qebul-etdi</loc><news:news><news:publication><news:name>Baku.tv</news:name>'
               '<news:language>az</news:language></news:publication><news:publication_date>2026-10-29T09:28:27+04:00</news:publication_date>'
               '<news:title>Prezident İlham Əliyev nazirləri qəbul etdi - Baku TV</news:title></news:news>'
               '<image:image><image:loc>https://baku.tv/storage/posts/list/1.webp</image:loc></image:image></url>'
               '<url><loc>https://baku.tv/sehife</loc><lastmod>2026-10-29T00:00:00+04:00</lastmod></url></urlset>').encode("utf-8")
        items = updater.parse_feed(xml)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["title"], "Prezident İlham Əliyev nazirləri qəbul etdi - Baku TV")
        self.assertEqual(items[0]["image"], "https://baku.tv/storage/posts/list/1.webp")
        self.assertEqual(updater.to_iso(items[0]["pubDate"]), "2026-10-29T05:28:27+00:00")

    def test_html_sources_go_through_the_page_parser_and_are_in_the_feed_list(self):
        names = {f[0]: f[1] for f in updater.AZ_FEEDS}
        for name in ("Cross Media", "Xalq qəzeti", "Yeni Azərbaycan", "Baku TV", "Azərbaycan qəzeti"):
            self.assertIn(name, names)
        self.assertIn(names["Cross Media"], updater.PAGE_PARSERS)
        page = ('<div class="category-card"><a href="https://crossmedia.az/az/article/1"><h3>Prezident İlham Əliyev fərman imzalayıb</h3>'
                '<p class="date"><span>10:00 29.10.2026</span></p></a></div>')
        with patch.object(updater, "fetch", return_value=page.encode("utf-8")):
            source, items, err, used = updater.fetch_feed(("Cross Media", names["Cross Media"], "az", None))
        self.assertIsNone(err)
        self.assertEqual([i["title"] for i in items], ["Prezident İlham Əliyev fərman imzalayıb"])


class PresidentPageTest(unittest.TestCase):
    PAGE = """
    <article class="news-photo"><div class="news-photo_category"><span class="category_date">27 oktyabr 2026<br>13:50</span></div>
      <a class="news-photo_body" href="/az/articles/view/74332"><div class="news-photo_photo"><img src="https://static.president.az/a.jpg" alt=""></div>
      <div class="news-photo_label"><span class="label-title">İlham Əliyev ICESCO-nun Baş direktorunu qəbul edib</span></div></a></article>
    <article class="news-video news-photo"><div class="news-video_category"><span class="category_date">27 oktyabr 2026<br>10:00</span></div>
      <div class="news-video_body"><div class="news-video_video"><iframe src="https://www.youtube.com/embed/WO5xn-6-IQI?rel=0"></iframe></div>
      <a class="news-video_label" href="/az/articles/view/74324"> İlham Əliyev Forumun açılışında çıxış edib <span class="news-video_duration"></span></a></div></article>
    <article class="news-text"><div class="news-text_category"><span class="category_date">21 oktyabr 2026<br>19:35</span></div>
      <a class="news-text_body" href="/az/articles/view/74257"><span>Ərdoğan İlham Əliyevə zəng edib</span><p>Oktyabrın 21-də zəng edib.</p></a></article>
    """

    def test_all_three_block_types_are_parsed(self):
        items = updater.parse_president_page(self.PAGE)
        self.assertEqual([i["link"].rsplit("/", 1)[1] for i in items], ["74332", "74324", "74257"])
        self.assertEqual(items[0]["pubDate"], "2026-10-27T09:50:00+00:00")  # Bakı 13:50 → UTC
        self.assertEqual(items[1]["title"], "İlham Əliyev Forumun açılışında çıxış edib")
        self.assertEqual(items[1]["image"], "https://i.ytimg.com/vi/WO5xn-6-IQI/hqdefault.jpg")
        self.assertTrue(items[1]["video"])
        self.assertEqual(items[2]["description"], "Oktyabrın 21-də zəng edib.")
        self.assertEqual(items[2]["pubDate"], "2026-10-21T15:35:00+00:00")


def _yt_card(vid, title, ago=None):
    """Kanal səhifəsindəki video kartı YouTube-un öz sırası ilə: şəkil, başlıq, vaxt, SONRA contentId (2026-11-08 ölçülüb)."""
    when = f',{{"text":{{"content":"x"}},"accessibilityLabel":"{ago}"}}' if ago else ""
    return ('{"lockupViewModel":{"contentImage":{"thumbnailViewModel":{"image":{"sources":[{"url":"https://i.ytimg.com/vi/' + vid
            + '/hqdefault.jpg"}]}}},"metadata":{"lockupMetadataViewModel":{"title":{"content":"' + title + '"},"metadata":'
            '{"contentMetadataViewModel":{"metadataRows":[{"metadataParts":[{"text":{"content":"64 views"},"accessibilityLabel":"64 views"}'
            + when + ']}]}}}},"contentId":"' + vid + '","contentType":"LOCKUP_CONTENT_TYPE_VIDEO","rendererContext":{}}}')


def _yt_short(vid, title):
    return ('{"richItemRenderer":{"content":{"shortsLockupViewModel":{"entityId":"shorts-shelf-item-' + vid + '","accessibilityText":"'
            + title + ', 553 views - play Short","onTap":{"innertubeCommand":{"reelWatchEndpoint":{"videoId":"' + vid + '"}}},'
            '"overlayMetadata":{"primaryText":{"content":"' + title + '"}}}}}}')


class YouTubeTest(unittest.TestCase):
    def test_channel_page_parser(self):
        page = "x" + _yt_card("nckqYOoK5lw", "Kiyev problemi \\u2014 test", "21 minutes ago") + "," + _yt_card("trDnnGEAkRk", "İkinci")
        now = datetime.datetime(2026, 10, 28, 12, 0, tzinfo=datetime.timezone.utc)
        items = updater.parse_yt_channel_page(page, now=now)
        self.assertEqual([i["link"][-11:] for i in items], ["nckqYOoK5lw", "trDnnGEAkRk"])
        self.assertEqual(items[0]["title"], "Kiyev problemi — test")
        self.assertEqual(items[0]["pubDate"], "2026-10-28T11:39:00+00:00")
        self.assertEqual(items[1]["pubDate"], "2026-10-28T12:00:00+00:00")
        self.assertTrue(items[0]["image"].endswith("/nckqYOoK5lw/hqdefault.jpg"))

    def test_each_video_keeps_its_own_title_and_time(self):
        """2026-11-08: kart başlığı və vaxtı contentId-dən əvvəl yazır; əvvəlki oxuma hər videoya növbəti videonun başlığını və
        vaxtını verirdi (Prezidentin videoları saytda 1-1,5 saat erkən görünürdü)."""
        page = (_yt_card("Gwr6OTkoTyI", "Türkiyə Prezidenti Rəcəb Tayyib Ərdoğanın Azərbaycana rəsmi səfəri", "5 minutes ago")
                + _yt_card("U82hov62csk", "Zəngilan Şəhər Təhsil Kompleksinin açılışı", "1 day ago")
                + _yt_card("IsyEx2aYBMg", "Cahangirbəyli kəndinin açılışı", "2 days ago"))
        now = datetime.datetime(2026, 11, 8, 16, 24, tzinfo=datetime.timezone.utc)
        got = [(i["link"][-11:], i["title"], i["pubDate"]) for i in updater.parse_yt_channel_page(page, now=now)]
        self.assertEqual(got, [("Gwr6OTkoTyI", "Türkiyə Prezidenti Rəcəb Tayyib Ərdoğanın Azərbaycana rəsmi səfəri", "2026-11-08T16:19:00+00:00"),
                               ("U82hov62csk", "Zəngilan Şəhər Təhsil Kompleksinin açılışı", "2026-11-07T16:24:00+00:00"),
                               ("IsyEx2aYBMg", "Cahangirbəyli kəndinin açılışı", "2026-11-06T16:24:00+00:00")])

    def test_streamed_video_has_its_time(self):
        page = _yt_card("au7VunC4xsY", "Azərbaycan və Türkiyə Prezidentlərinin mətbuata bəyanatları", "Streamed 4 hours ago")
        now = datetime.datetime(2026, 11, 8, 16, 24, tzinfo=datetime.timezone.utc)
        self.assertEqual(updater.parse_yt_channel_page(page, now=now)[0]["pubDate"], "2026-11-08T12:24:00+00:00", "«streams» səhifəsi")

    def test_shorts_page_parser(self):
        page = "x" + _yt_short("gRfCgiLSOpA", "Dünyada bizim qədər bir-birinə bağlı olan xalqlar da yoxdur") + _yt_short("S6nc69RIa9g", "İkinci")
        got = updater.parse_yt_shorts_page(page)
        self.assertEqual([(i["link"], i["title"]) for i in got],
                         [("https://www.youtube.com/shorts/gRfCgiLSOpA", "Dünyada bizim qədər bir-birinə bağlı olan xalqlar da yoxdur"),
                          ("https://www.youtube.com/shorts/S6nc69RIa9g", "İkinci")])
        self.assertNotIn("pubDate", got[0], "Shorts səhifəsi vaxt yazmır")


class OfficialYouTubeTest(unittest.TestCase):
    """Sahib 2026-11-08: «1 dəq öncə Mehriban Əliyeva Youtubda paylaşımı bizdə yoxdur». Video kanalda 16:19-da idi, RSS-də 16:27-də;
    sayt yalnız RSS-ə baxırdı, sosial lent də 4-5 dəqiqədə bir yığılıb 10 dəqiqədə bir sayta gedirdi."""
    NOW = datetime.datetime(2026, 11, 8, 16, 24, tzinfo=datetime.timezone.utc)
    FEED = "https://www.youtube.com/feeds/videos.xml?channel_id=UCdT9CFMpO_o1Sy10Dz2b9DQ"

    @staticmethod
    def rss(vid, title, when, short=False):
        link = f"https://www.youtube.com/shorts/{vid}" if short else f"https://www.youtube.com/watch?v={vid}"
        return {"title": title, "link": link, "pubDate": when, "image": f"https://i1.ytimg.com/vi/{vid}/hqdefault.jpg"}

    def test_new_video_comes_from_the_channel_page_before_rss_has_it(self):
        rss = [self.rss("U82hov62csk", "Zəngilan Şəhər Təhsil Kompleksinin açılışı", "2026-11-06T18:54:06+00:00"),
               self.rss("IsyEx2aYBMg", "Cahangirbəyli", "2026-11-06T18:41:04+00:00")]
        page = updater.parse_yt_channel_page(_yt_card("Gwr6OTkoTyI", "Ərdoğanın rəsmi səfəri", "5 minutes ago")
                                             + _yt_card("U82hov62csk", "səhifədəki başlıq", "1 day ago"), now=self.NOW)
        items, top = updater.merge_yt(rss, page, None, now=self.NOW)
        self.assertEqual([(i["link"][-11:], i["pubDate"], i["approx"]) for i in items],
                         [("Gwr6OTkoTyI", "2026-11-08T16:19:00+00:00", True),
                          ("U82hov62csk", "2026-11-06T18:54:06+00:00", False),
                          ("IsyEx2aYBMg", "2026-11-06T18:41:04+00:00", False)])
        self.assertEqual(items[1]["title"], "Zəngilan Şəhər Təhsil Kompleksinin açılışı", "RSS-dəki video RSS-in başlığı və dəqiq vaxtı ilə")
        self.assertIsNone(top)
        self.assertEqual([i["link"][-11:] for i in updater.merge_yt(None, page, None, now=self.NOW)[0]], ["Gwr6OTkoTyI", "U82hov62csk"],
                         "RSS alınmasa kanal səhifəsi")
        self.assertEqual(len(updater.merge_yt(rss + rss, page + page, None, now=self.NOW)[0]), 3, "eyni video bir dəfə")
        self.assertEqual(len(updater.merge_yt(rss, page, None, limit=2, now=self.NOW)[0]), 2)

    def test_new_shorts_are_the_ones_above_a_known_short(self):
        rss = [self.rss("S6nc69RIa9g", "Sizin dəstəyiniz", "2026-11-08T16:13:31+00:00", short=True)]
        shorts = updater.parse_yt_shorts_page(_yt_short("gRfCgiLSOpA", "Dünyada bizim qədər") + _yt_short("S6nc69RIa9g", "Sizin dəstəyiniz")
                                              + _yt_short("wA6y0JtLFTg", "Şuşada görüş"))
        items, top = updater.merge_yt(rss, [], shorts, now=self.NOW)
        self.assertEqual([(i["link"], i["pubDate"]) for i in items],
                         [("https://www.youtube.com/shorts/gRfCgiLSOpA", "2026-11-08T16:24:00+00:00"),
                          ("https://www.youtube.com/shorts/S6nc69RIa9g", "2026-11-08T16:13:31+00:00")])
        self.assertEqual(top, "gRfCgiLSOpA")
        self.assertEqual(updater.merge_yt([], [], shorts, now=self.NOW), ([], "gRfCgiLSOpA"),
                         "tanınan Shorts yoxdursa hansının yeni olduğu bilinmir: köhnə Shorts təzə kimi görünməsin")
        self.assertEqual([i["link"][-11:] for i in updater.merge_yt([], [], shorts, top="S6nc69RIa9g", now=self.NOW)[0]], ["gRfCgiLSOpA"],
                         "keçən dəfə ən üstdə olan Shorts")
        self.assertEqual([i["link"][-11:] for i in updater.merge_yt([], [], shorts, known={"wA6y0JtLFTg"}, now=self.NOW)[0]],
                         ["gRfCgiLSOpA", "S6nc69RIa9g"], "əvvəlki yazılardakı Shorts")
        self.assertEqual(updater.merge_yt([], [], shorts, top="gRfCgiLSOpA", now=self.NOW), ([], "gRfCgiLSOpA"), "yeni Shorts yoxdur")

    def test_update_social_keeps_page_times_takes_rss_times_and_stamps_the_status(self):
        acct = [(self.FEED, "birinci-xanim", "Mehriban Əliyeva")]
        later = self.NOW + datetime.timedelta(hours=1, minutes=6)
        page = lambda ago, now: updater.parse_yt_channel_page(_yt_card("Gwr6OTkoTyI", "Ərdoğanın rəsmi səfəri", ago)
                                                              + _yt_card("U82hov62csk", "Zəngilan", "1 day ago"), now=now)
        stream = lambda ago, now: updater.parse_yt_channel_page(_yt_card("au7VunC4xsY", "Mətbuata bəyanatlar", ago), now=now)
        pages = {(self.FEED, "rss"): [self.rss("U82hov62csk", "Zəngilan", "2026-11-06T18:54:06+00:00")],
                 (self.FEED, "videos"): page("5 minutes ago", self.NOW), (self.FEED, "streams"): stream("Streamed 4 hours ago", self.NOW),
                 (self.FEED, "shorts"): []}
        with tempfile.TemporaryDirectory() as tmp:
            d = pathlib.Path(tmp)
            # Köhnə oxumanın səhv (erkən) vaxtı: RSS-dəki video RSS-in vaxtını alır.
            (d / "social.json").write_text(json.dumps({"posts": [{"id": "x" * 16, "who": "birinci-xanim", "network": "YouTube",
                                                                    "url": "https://www.youtube.com/watch?v=U82hov62csk",
                                                                    "publishedAt": "2026-11-06T18:41:08+00:00"}]}), encoding="utf-8")
            with patch.object(updater, "SOCIAL_FILE", d / "social.json"), patch.object(updater, "SOCIAL_ARCHIVE_FILE", d / "a.json"), \
                    patch.object(updater, "STATUS_FILE", d / "status.json"), patch.object(updater, "YT_ACCOUNTS", acct), \
                    patch.object(updater, "yt_account_pages", lambda accounts: pages), patch.object(updater, "read_feed", lambda *a, **k: []), \
                    patch.object(updater, "write_social_share_pages", lambda rows, root=None: 0), \
                    patch.object(updater, "merge_sources", lambda rows: None):
                updater.update_social()
                first = json.loads((d / "social.json").read_text(encoding="utf-8"))
                pages[(self.FEED, "videos")] = page("1 hour ago", later)  # bir saat sonra səhifə «1 hour ago» yazır
                pages[(self.FEED, "streams")] = stream("Streamed 5 hours ago", later)
                updater.update_social()
                second = json.loads((d / "social.json").read_text(encoding="utf-8"))
                updater.write_status(True, 1, 1)
                plain = json.loads((d / "status.json").read_text(encoding="utf-8"))
                with patch.dict(updater.os.environ, {"SOCIAL_LOOP": "1"}):
                    updater.write_status(True, 1, 1)
                status = json.loads((d / "status.json").read_text(encoding="utf-8"))
        self.assertEqual([(p["url"][-11:], p["publishedAt"]) for p in first["posts"]],
                         [("Gwr6OTkoTyI", "2026-11-08T16:19:00+00:00"), ("au7VunC4xsY", "2026-11-08T12:24:00+00:00"),
                          ("U82hov62csk", "2026-11-06T18:54:06+00:00")])
        self.assertEqual(second["posts"], first["posts"], "səhifənin təxmini vaxtı ilk görüldüyü kimi qalır, sıra sürüşmür")
        self.assertRegex(first["rev"], r"^[0-9a-f]{10}$")
        self.assertEqual(second["rev"], first["rev"], "dəyişməyən yazıların möhürü dəyişmir: sayt təkrar çəkmir")
        self.assertNotIn("social", plain, "bayraqsız (köhnə pipeline) möhür yoxdur: sayt əvvəlki kimi saytın faylını çəkir")
        self.assertEqual(status["social"], second["rev"])

    def test_slow_cycle_leaves_social_to_the_minute_loop(self):
        calls = []
        names = ["compute_groups", "update_markets", "resolve_undated", "update_social", "update_video", "update_football", "update_sports",
                 "retire_reader", "refresh_slow_feeds", "update_city_data", "write_public", "update_archive", "update_team_pages"]
        fakes = {n: (lambda n=n: calls.append(n)) for n in names}
        with patch.multiple(updater, read_feed=lambda *a, **k: [], fill_og_images=lambda *a, **k: None, drop_dead_images=lambda a: a, **fakes):
            updater.slow_cycle()
            self.assertIn("update_social", calls, "köhnə pipeline (bayraqsız): yavaş dövrədə")
            calls.clear()
            with patch.dict(updater.os.environ, {"SOCIAL_LOOP": "1"}):
                updater.slow_cycle()
        self.assertNotIn("update_social", calls)
        self.assertIn("update_video", calls)

    def test_social_mode_runs_only_the_social_step(self):
        called = []
        with patch.object(updater, "update_social", lambda: called.append("social")), \
                patch.object(updater, "main", lambda *a, **k: called.append("main")), \
                patch.object(updater.sys, "argv", ["updater.py", "--social"]):
            self.assertEqual(updater.run(), 0)
        self.assertEqual(called, ["social"])

    def test_pipeline_runs_the_social_loop_every_minute_and_sends_it_live(self):
        sh = (pathlib.Path(updater.__file__).parent / ".github" / "scripts" / "pipeline.sh").read_text(encoding="utf-8")
        self.assertLessEqual(int(re.search(r'^SOCIAL_EVERY="\$\{SOCIAL_EVERY:-(\d+)\}"', sh, re.M).group(1)), 60)
        self.assertIn("export SOCIAL_LOOP=1", sh)
        self.assertIn("social_loop &", sh)
        loop = sh[sh.index("social_loop() {"):sh.index("# Asılan dövrəni tutur")]
        self.assertIn('"$CUR/updater.py" --social', loop)
        self.assertNotIn("run_py", loop, "köhnə kod ehtiyatı --social bilmir, tam yeniləməyə keçərdi")
        self.assertIn('grep -q -- \'"--social"\' "$CUR/updater.py"', loop)
        self.assertIn("latest.tr markets social; do", sh)
        self.assertIn('self_watch $$ "$SLOW_PID" "$LINKS_PID" "$SOCIAL_PID" &', sh)


class SocialFromNewsTest(unittest.TestCase):
    def test_first_seen_time_is_kept_for_known_videos(self):
        old = [{"url": "https://y/1", "publishedAt": "2026-10-27T10:00:00+00:00"}]
        items = [{"url": "https://y/1", "publishedAt": "2026-10-28T05:33:00+00:00"},
                 {"url": "https://y/2", "publishedAt": "2026-10-28T05:33:00+00:00"}]
        updater._keep_first_seen(items, old)
        self.assertEqual(items[0]["publishedAt"], "2026-10-27T10:00:00+00:00")
        self.assertEqual(items[1]["publishedAt"], "2026-10-28T05:33:00+00:00")

    def test_leadership_posts_are_taken_from_news_and_deduplicated(self):
        arts = [
            # başlıqda ad yoxdur: yalnız Zuğulbada olan (bizim Prezident olduğu sübut olunmuş) xəbər onun adına yazılır
            {"id": "1", "title": "Prezidentin sosial şəbəkə hesablarında forumun açılışına dair video paylaşılıb", "category": "prezident",
             "source": "Modern.az", "sourceUrl": "https://m/1", "publishedAt": "2026-10-27T11:57:00+00:00", "alts": []},
            {"id": "6", "title": "Prezident sosial şəbəkədə yanğınla bağlı paylaşım edib", "category": "dunya",
             "source": "Publika.az", "sourceUrl": "https://p/6", "publishedAt": "2026-10-27T19:57:00+00:00", "alts": []},
            {"id": "2", "title": "Mehriban Əliyeva bugünkü sərgidən paylaşım etdi - Video",
             "source": "Azpolitika.info", "sourceUrl": "https://a/2", "publishedAt": "2026-10-27T15:35:00+00:00", "alts": []},
            {"id": "3", "title": "Mehriban Əliyevanın Instagram hesabında sərgidən videoçarx paylaşıldı",
             "source": "Teleqraf", "sourceUrl": "https://t/3", "publishedAt": "2026-10-27T15:50:00+00:00", "alts": [{}, {}]},
            {"id": "4", "title": "Zəfər xronikası. 28 oktyabr 2020: Mehriban Əliyeva paylaşım edib",
             "source": "Ordu.az", "sourceUrl": "https://o/4", "publishedAt": "2026-10-28T03:05:00+00:00", "alts": []},
            {"id": "5", "title": "Nazir paylaşım edib", "source": "X", "sourceUrl": "https://x/5", "publishedAt": "2026-10-28T03:05:00+00:00"},
        ]
        posts = updater.social_from_news(arts)
        self.assertEqual([p["who"] for p in posts], ["prezident", "birinci-xanim"])
        self.assertEqual(posts[0]["network"], "X")
        self.assertEqual(posts[0]["via"], "Modern.az")
        # eyni paylaşım: 3 mənbəli başlıq qalır, vaxt ilk xəbərinki, şəbəkə Instagram
        self.assertEqual(posts[1]["id"], "3")
        self.assertEqual(posts[1]["publishedAt"], "2026-10-27T15:35:00+00:00")
        self.assertEqual(posts[1]["network"], "Instagram")
        self.assertNotIn("_t", posts[1])


class ImageTest(unittest.TestCase):
    def test_modern_az_feed_photo_points_at_the_working_path(self):
        # 2026-11-10: Modern.az RSS-indəki bütün şəkillər /file/articles/... (404, wsrv.nl da 404), eyni fayl /photo/orginal/... yolundadır
        item = updater.ET.fromstring('<item><enclosure type="image/jpeg" url="//files.modern.az/file/articles/2026/11/10/1794311920_images-10.jpg" /></item>')
        self.assertEqual(updater.image_of(item, "https://modern.az/az/dunya/852617/x/", ""),
                         "https://files.modern.az/photo/orginal/2026/11/10/1794311920_images-10.jpg")
        # loqo damğalı foto tarixli «/logo/» qovluğundadır: xəbər fotosudur, saytın loqosu deyil
        logo_dir = '<item><enclosure type="image/jpeg" url="//files.modern.az/file/articles/2026/11/10/logo/1794304049_1561837_a7183224a68a56e8.png" /></item>'
        self.assertEqual(updater.image_of(updater.ET.fromstring(logo_dir), "https://modern.az/az/aktual/852575/x/", ""),
                         "https://files.modern.az/photo/orginal/2026/11/10/logo/1794304049_1561837_a7183224a68a56e8.png")
        self.assertTrue(updater._is_generic_img("https://olke.az/theme/frontend/olke/style/default/images/logo.png"))
        self.assertTrue(updater._is_generic_img("https://example.az/uploads/logo/site.png"))
        self.assertEqual(updater.fix_image_url("https://apa.az/file/articles/1.jpg"), "https://apa.az/file/articles/1.jpg")
        # lentdən əvvəl düşmüş köhnə sətir və onun alt mənbəsi də sürətli dövrədə düzəlir
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, "OG_FILE", pathlib.Path(tmp) / "og.json"), patch.object(updater, "IMG_CHECK_FILE", pathlib.Path(tmp) / "c.json"):
            rows = [{"sourceUrl": "https://modern.az/az/olke/852586/x/", "imageUrl": "https://files.modern.az/file/articles/2026/11/10/a.jpg",
                     "alts": [{"source": "Modern.az", "sourceUrl": "https://modern.az/2", "imageUrl": "https://files.modern.az/file/articles/2026/11/10/b.jpg"}]}]
            updater.apply_og_cache(rows)
        self.assertEqual(rows[0]["imageUrl"], "https://files.modern.az/photo/orginal/2026/11/10/a.jpg")
        self.assertEqual(rows[0]["alts"][0]["imageUrl"], "https://files.modern.az/photo/orginal/2026/11/10/b.jpg")

    def test_an_unanswered_image_check_is_retried_not_remembered_as_alive(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, "CACHE_DIR", pathlib.Path(tmp)), patch.object(updater, "IMG_CHECK_FILE", pathlib.Path(tmp) / "c.json"):
            row = {"sourceUrl": "https://x.az/1", "imageUrl": "https://img.x.az/1.jpg"}
            with patch.object(updater, "_image_dead", return_value=None) as probe:
                updater.drop_dead_images([dict(row)])
                updater.drop_dead_images([dict(row)])
            self.assertEqual(probe.call_count, 2, "vaxt keçməsi / 403 «sağlam» kimi yadda qalmır")
            with patch.object(updater, "_image_dead", return_value=True):
                out = updater.drop_dead_images([dict(row)])
            self.assertIsNone(out[0]["imageUrl"])
        with patch.object(updater.urllib.request, "urlopen", side_effect=urllib.error.HTTPError("u", 403, "x", {}, None)):
            self.assertIsNone(updater._image_dead("https://img.x.az/1.jpg"))
        with patch.object(updater.urllib.request, "urlopen", side_effect=urllib.error.HTTPError("u", 404, "x", {}, None)):
            self.assertTrue(updater._image_dead("https://img.x.az/1.jpg"))
        with patch.object(updater.urllib.request, "urlopen", side_effect=TimeoutError()):
            self.assertIsNone(updater._image_dead("https://img.x.az/1.jpg"))

    def test_failed_photo_lookup_is_retried_then_backed_off(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = pathlib.Path(tmp)
            cache = folder / 'og.json'
            url = 'https://example.com/article'
            cache.write_text(json.dumps({url: ''}), encoding='utf-8')
            with patch.object(updater, 'OG_FILE', cache), patch.object(updater, 'OUT_DIR', folder), patch.object(updater, '_fetch_og', return_value='') as fetch:
                updater.fill_og_images([{'sourceUrl': url}])
                self.assertEqual(fetch.call_count, 1)
                updater.fill_og_images([{'sourceUrl': url}])
                self.assertEqual(fetch.call_count, 1)
                stored = json.loads(cache.read_text(encoding='utf-8'))
                stored['_meta']['retryAfter'][url] = 0
                cache.write_text(json.dumps(stored), encoding='utf-8')
                fetch.return_value = 'https://example.com/photo.jpg'
                article = {'sourceUrl': url}
                updater.fill_og_images([article])
                self.assertEqual(fetch.call_count, 2)
                self.assertEqual(article['imageUrl'], 'https://example.com/photo.jpg')

    def test_fresh_articles_get_their_photo_without_waiting_for_the_slow_cycle(self):
        # Sahib (2026-11-06): şəkilsiz kart olmamalıdır. --og yalnız təzə şəkilsiz xəbərləri yoxlayır, yavaş dövrənin tapdıqlarını silmir.
        now = datetime.datetime(2026, 11, 6, 14, 0, tzinfo=datetime.timezone.utc)
        iso = lambda m: (now - datetime.timedelta(minutes=m)).isoformat()
        rows = [{"sourceUrl": "https://x.az/new", "publishedAt": iso(2)},
                {"sourceUrl": "https://x.az/has", "publishedAt": iso(2), "imageUrl": "https://x.az/h.jpg"},
                {"sourceUrl": "https://x.az/old", "publishedAt": iso(600)},
                {"sourceUrl": "https://x.az/down", "publishedAt": iso(3)}]
        with tempfile.TemporaryDirectory() as tmp:
            folder = pathlib.Path(tmp)
            cache = folder / "og.json"
            cache.write_text(json.dumps({"https://x.az/slow": "https://x.az/s.jpg"}), encoding="utf-8")
            photo = {"https://x.az/new": "https://x.az/n.jpg", "https://x.az/down": None}
            with patch.object(updater, "OG_FILE", cache), patch.object(updater, "OUT_DIR", folder), \
                 patch.object(updater, "read_feed", return_value=rows), \
                 patch.object(updater, "_fetch_og", side_effect=lambda u, skip=(): photo[u]) as fetch:
                self.assertEqual(updater.fill_fresh_og(now.timestamp()), 1)
                self.assertEqual(sorted(c.args[0] for c in fetch.call_args_list), ["https://x.az/down", "https://x.az/new"])
                stored = json.loads(cache.read_text(encoding="utf-8"))
                self.assertEqual(stored["https://x.az/new"], "https://x.az/n.jpg")
                self.assertEqual(stored["https://x.az/slow"], "https://x.az/s.jpg")
                self.assertGreater(stored["_meta"]["retryAfter"]["https://x.az/down"], now.timestamp())
                updater.fill_fresh_og(now.timestamp())
                self.assertEqual(fetch.call_count, 2, "tapılan şəkil və tezliklə yenidən yoxlanacaq səhifə təkrar sorğulanmır")
                updater.fill_fresh_og(now.timestamp() + 61)
                self.assertEqual(fetch.call_args.args[0], "https://x.az/down", "şəbəkə xətası bir dəqiqə sonra yenidən yoxlanır")
            article = {"sourceUrl": "https://x.az/new"}
            with patch.object(updater, "OG_FILE", cache), patch.object(updater, "IMG_CHECK_FILE", folder / "none.json"):
                updater.apply_og_cache([article])
            self.assertEqual(article["imageUrl"], "https://x.az/n.jpg", "sürətli dövrə şəkli növbəti dəqiqədə götürür")

    def test_generic_share_images_are_rejected_and_real_ones_kept(self):
        self.assertTrue(updater._is_generic_img("https://azertag.az/resources/images/social.jpg"))
        self.assertTrue(updater._is_generic_img("https://static.president.az/assets/president-administration-abcd.png"))
        self.assertTrue(updater._is_generic_img("https://img.piri.net/resim/imagecrop/2026/04/01/09/50/tr_son_dakika_530x530.jpg"))
        self.assertFalse(updater._is_generic_img("https://static.president.az/upload/960x572/2026/10/27/a.jpg"))
        page = b'<html><head><meta property="og:image" content="https://azertag.az/resources/images/social.jpg"/>' \
               b'<link rel="image_src" href="/files/2026/real.jpg"></head></html>'
        self.assertEqual(updater._og_from_html(page, "https://azertag.az/xeber/1"), "https://azertag.az/files/2026/real.jpg")
        ld = b'<script type="application/ld+json">{"@type":"NewsArticle","image":{"@type":"ImageObject","url":"https://x.az/p.jpg"}}</script>'
        self.assertEqual(updater._og_from_html(ld, "https://x.az/a"), "https://x.az/p.jpg")


    def test_azertac_video_frame_or_photo_comes_from_the_page_when_og_is_the_logo(self):
        # Sahib, 2026-11-08: «ən önəmli AZƏRTAC xəbərində şəkil yoxdur». og:image social.jpg-dir, xəbərin öz kadrı səhifədədir.
        head = b'<meta property="og:image" content="https://azertag.az/resources/images/social.jpg" />'
        side = b"<video class='preview-video'><source data-src='/files/video/2026/3/x.mp4'></video><img data-src='/files/2026/3/1200x630/other_1200x630.jpg'>"
        video = head + b'<div class="news-video entry-header"><div class="entry-thumbnail"><a href="https://video.azertag.az/site/video/1">' \
                       b"<img data-src='/files/video_photo/2026/3/1200x630/1794138652_1200x630.jpg?v=6af064b5ef1d8' class='img-fluid lazyload'></a></div></div>" + side
        url = "https://azertag.az/xeber/deputat_video-4501596"
        self.assertEqual(updater._og_from_html(video, url), "https://azertag.az/files/video_photo/2026/3/1200x630/1794138652_1200x630.jpg")
        photo = head + b'<img src="/files/2026/3/1200x630/1794137694_1200x630.jpeg" alt="x" class="news-img" style="cursor: pointer;">' + side
        self.assertEqual(updater._og_from_html(photo, url), "https://azertag.az/files/2026/3/1200x630/1794137694_1200x630.jpeg")
        self.assertEqual(updater._og_from_html(head + side, url), "", "yan sütundakı başqa xəbərin şəkli götürülmür")
        other = photo.replace(b"azertag.az/resources", b"x.az/resources")
        self.assertEqual(updater._og_from_html(other, "https://x.az/xeber/a-4501596"), "", "bu qayda yalnız AZƏRTAC üçündür")

    def test_fresh_story_without_a_photo_is_checked_again_in_15_minutes_not_6_hours(self):
        # AZƏRTAC fotonu xəbərdən 30-60 dəqiqə sonra yükləyir: yavaş dövrənin 6 saatlıq qeydi 15 dəqiqəlik təzə yoxlamanı bağlayırdı.
        now = datetime.datetime.now(datetime.timezone.utc)
        fresh = {"sourceUrl": "https://azertag.az/xeber/a-4501500", "publishedAt": (now - datetime.timedelta(minutes=10)).isoformat()}
        old = {"sourceUrl": "https://x.az/old", "publishedAt": (now - datetime.timedelta(hours=5)).isoformat()}
        undated = {"sourceUrl": "https://x.az/undated"}
        with tempfile.TemporaryDirectory() as tmp:
            folder = pathlib.Path(tmp)
            with patch.object(updater, "OG_FILE", folder / "og.json"), patch.object(updater, "OUT_DIR", folder), patch.object(updater, "_fetch_og", return_value=""):
                updater.fill_og_images([fresh, old, undated])
            retry = json.loads((folder / "og.json").read_text(encoding="utf-8"))["_meta"]["retryAfter"]
        t = now.timestamp()
        self.assertLess(retry[fresh["sourceUrl"]], t + 1000)
        self.assertGreater(retry[old["sourceUrl"]], t + 5 * 3600)
        self.assertGreater(retry[undated["sourceUrl"]], t + 5 * 3600)


    def test_an_old_6_hour_wait_is_cut_to_15_minutes_while_the_story_is_fresh(self):
        # Düzəlişdən əvvəl yazılmış 6 saatlıq qeyd təzə xəbəri saxlayırdı: iki AZƏRTAC video xəbəri lentdən şəkilsiz çıxacaqdı.
        now = datetime.datetime.now(datetime.timezone.utc)
        t = now.timestamp()
        fresh = {"sourceUrl": "https://azertag.az/xeber/v-4501596", "publishedAt": (now - datetime.timedelta(minutes=80)).isoformat()}
        old = {"sourceUrl": "https://x.az/old", "publishedAt": (now - datetime.timedelta(hours=5)).isoformat()}
        with tempfile.TemporaryDirectory() as tmp:
            folder = pathlib.Path(tmp)
            cache = folder / "og.json"
            meta = lambda: json.loads(cache.read_text(encoding="utf-8"))["_meta"]["retryAfter"]
            cache.write_text(json.dumps({fresh["sourceUrl"]: "", old["sourceUrl"]: "", "_meta": {"retryAfter": {fresh["sourceUrl"]: t + 6 * 3600, old["sourceUrl"]: t + 6 * 3600}}}), encoding="utf-8")
            with patch.object(updater, "OG_FILE", cache), patch.object(updater, "OUT_DIR", folder), \
                 patch.object(updater, "_fetch_og", return_value="https://azertag.az/files/video_photo/1.jpg") as fetch:
                updater.fill_og_images([dict(fresh), dict(old)])
                self.assertEqual(fetch.call_count, 0, "15 dəqiqə hələ keçməyib")
                self.assertLessEqual(meta()[fresh["sourceUrl"]], t + 1000)
                self.assertGreater(meta()[old["sourceUrl"]], t + 5 * 3600, "köhnə xəbərin qeydi dəyişmir")
                updater.fill_og_images([dict(fresh), dict(old)])
                self.assertLessEqual(meta()[fresh["sourceUrl"]], t + 1000, "qeyd hər dövrədə irəli sürüşmür")
                stored = json.loads(cache.read_text(encoding="utf-8"))
                stored["_meta"]["retryAfter"][fresh["sourceUrl"]] = t - 1
                cache.write_text(json.dumps(stored), encoding="utf-8")
                row = dict(fresh)
                updater.fill_og_images([row, dict(old)])
                self.assertEqual([c.args[0] for c in fetch.call_args_list], [fresh["sourceUrl"]])
                self.assertEqual(row["imageUrl"], "https://azertag.az/files/video_photo/1.jpg")


class AttachFreshTest(unittest.TestCase):
    """Yavaş prosesdən sonra gələn təzə xəbər sürətli dövrədə eyni hadisənin kartına qoşulur."""
    NOW = datetime.datetime(2026, 11, 2, 20, 0, tzinfo=datetime.timezone.utc)

    def art(self, source, title, minutes, **kw):
        t = (self.NOW - datetime.timedelta(minutes=minutes)).isoformat()
        return {"source": source, "sourceUrl": f"https://{source.lower()}.az/{minutes}", "title": title, "publishedAt": t, **kw}

    def test_fresh_copy_joins_the_older_card(self):
        old = self.art("Oxu24", "Putin Rzayi ilə telefon danışığı apardı", 240, alts=[{"source": "Report", "sourceUrl": "https://report.az/1"}])
        new = self.art("Bakupost", "Putin Rzayi ilə telefon danışığı apardı", 5)
        out = updater.attach_fresh([new, old], now=self.NOW)
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["source"], "Oxu24")
        self.assertEqual([x["source"] for x in out[0]["alts"]], ["Bakupost", "Report"])

    def test_similar_fresh_titles_merge_once(self):
        a = self.art("Moderator", "Gəncədə 34 yaşlı şəxs bıçaqlandı xəstəxanaya çatdırıldı", 3)
        b = self.art("Teleqraf", "Gəncədə 34 yaşlı şəxs bıçaqlandı xəstəxanaya çatdırıldı", 6)
        c = self.art("Qafqazinfo", "Gəncədə 34 yaşlı şəxs bıçaqlandı xəstəxanaya çatdırıldı", 7)
        out = updater.attach_fresh([a, b, c], now=self.NOW)
        self.assertEqual(len(out), 1)
        self.assertEqual(len(out[0]["alts"]), 2)

    def test_same_source_official_and_old_are_left_alone(self):
        same = [self.art("Oxu", "Bakıda yeni park açıldı sakinlər sevinir", 3), {**self.art("Oxu", "Bakıda yeni park açıldı sakinlər sevinir", 9), "sourceUrl": "https://oxu.az/x"}]
        self.assertEqual(len(updater.attach_fresh(same, now=self.NOW)), 2)
        official = [self.art("Prezident.az", "İlham Əliyev Fransa səfirini qəbul edib", 3), self.art("APA", "İlham Əliyev Fransa səfirini qəbul edib", 50)]
        self.assertEqual(len(updater.attach_fresh(official, now=self.NOW)), 2)
        old = [self.art("APA", "Sumqayıtda yanğın baş verib ev yandı", 90), self.art("Oxu", "Sumqayıtda yanğın baş verib ev yandı", 120)]
        self.assertEqual(len(updater.attach_fresh(old, now=self.NOW)), 2)

    def test_apply_groups_never_breaks_the_feed(self):
        with patch.object(updater, "attach_fresh", side_effect=RuntimeError("x")), patch.object(updater, "_read_json", return_value={}):
            arts = [self.art("APA", "Bir xəbər başlığı burada", 1)]
            self.assertEqual(updater.apply_groups(arts), arts)


class SameStoryCardTest(unittest.TestCase):
    """2026-11-10 canlı lent (sahib: «məzmunu eyni xəbərlər cəmlənmir»): 936 kartdan 54-ü başqa kartın eyni başlıqlı təkrarı idi."""
    NOW = datetime.datetime(2026, 11, 10, 12, 0, tzinfo=datetime.timezone.utc)

    def row(self, source, title, minutes, **kw):
        t = (self.NOW - datetime.timedelta(minutes=minutes)).isoformat()
        slug = re.sub(r"\W+", "-", source.lower())
        return {"source": source, "sourceUrl": f"https://{slug}.az/{minutes}", "title": title, "summary": "", "publishedAt": t,
                "category": "gundem", "lang": "az", **kw}

    def similar(self, a, b):
        ta, tb = updater._title_tokens(a), updater._title_tokens(b)
        return updater._titles_similar(ta, updater._shingles(ta), tb, updater._shingles(tb))

    def test_real_headlines_of_one_story_are_similar(self):
        same = [("İlham Əliyev Ərdoğana başsağlığı verdi", "Prezident İlham Əliyev Ərdoğana başsağlığı verib"),
                ("İlham Əliyev Rəcəb Tayyib Ərdoğana başsağlığı verdi", "Prezident İlham Əliyev Türkiyə Prezidenti Rəcəb Tayyib Ərdoğana başsağlığı verib"),
                ("Azərbaycan aqrar məhsul istehsalını daha 3 il müddətinə ƏDV-dən azad edəcək", "Aqrar məhsul istehsalı daha 3 il müddətinə ƏDV-dən azad edilir"),
                ("Yol polisi səfərdən geri qayıdan sürücülərə müraciət etdi", "Yol polisi səfərdən geri qayıdan sürücülərə müraciət edib"),
                ("Aktyor Aslan Fətullayev Moskvada vəfat etdi", "Aslan Fətullayev vəfat etdi"),
                ("Bulvarda suya yıxılan gənc xilas edildi", "Bulvarda suya yıxılan şəxs belə xilas edildi - VİDEO"),
                ("Serbiya səfirinə \"Dostluq\" ordeni təqdim olunub", "Serbiya səfirinə \"Dostluq\" ordenini təqdim edildi")]
        for a, b in same:
            self.assertTrue(self.similar(a, b), (a, b))

    def test_shared_leader_name_and_verb_do_not_make_two_stories_one(self):
        # Konkret.az, Bakupost, Axar.az, News24.az-ın Polşa başsağlığı Ərdoğan kartına düşmüş, öz Ərdoğan xəbərləri ayrı kart qalmışdı
        self.assertFalse(self.similar("İlham Əliyev Ərdoğana başsağlığı verdi", "İlham Əliyev polşalı həmkarına başsağlığı verdi"))
        self.assertFalse(self.similar("Azərbaycan XİN Polşaya başsağlığı verdi", "Azərbaycan Prezidenti polşalı həmkarına başsağlığı verib"))
        rusiya = self.row("Azərbaycan qəzeti", "Rusiya mediası Prezident İlham Əliyevin Xankəndi və Şuşada çıxışlarını işıqlandırıb", 300,
                          summary="Rusiya mediası Prezident İlham Əliyevin Türkiyə Prezidenti Rəcəb Tayyib Ərdoğan ilə Xankəndi və Şuşada çıxışlarını geniş işıqlandırıb.")
        bass = self.row("Gündəlik.az", "İlham Əliyev Rəcəb Tayyib Ərdoğana başsağlığı verdi", 200,
                        summary="Prezident İlham Əliyev Türkiyə Prezidenti Rəcəb Tayyib Ərdoğana başsağlığı verib.")
        self.assertEqual(updater._same_event(rusiya, bass), 0)

    def test_condolence_cards_do_not_mix_and_each_site_counts_once(self):
        rows = [self.row(s, "İlham Əliyev Ərdoğana başsağlığı verdi", m) for s, m in (("Metbuat", 249), ("Konkret.az", 252), ("Axar.az", 254), ("Lent.az", 239))]
        rows += [self.row(s, "İlham Əliyev polşalı həmkarına başsağlığı verdi", m) for s, m in (("Konkret.az", 232), ("Axar.az", 240), ("Bakupost", 239))]
        rows += [self.row("Day.Az", "Prezident İlham Əliyev Rəcəb Tayyib Ərdoğana başsağlığı verib", 254)]
        out = updater.group_duplicates(rows)
        cards = sorted(sorted([a["source"], *(x["source"] for x in a.get("alts") or [])]) for a in out)
        self.assertEqual(cards, [["Axar.az", "Bakupost", "Konkret.az"], ["Axar.az", "Day.Az", "Konkret.az", "Lent.az", "Metbuat"]])

    def test_regrouping_keeps_alternatives_whose_title_differs_from_the_card(self):
        # Fanat.az kartının altındakı 3 «Arsen Venger FIFA prezidenti ola bilər» əsas başlığa bənzəmədiyi üçün hər hesablamada itirdi,
        # sürətli dövrə onları RSS-dən yenidən ayrı kart kimi qaytarırdı (hər hesablamada ~90 keçid)
        venger = "Arsen Venger FIFA prezidenti ola bilər"
        card = self.row("Fanat.az", "İnfantinoya ciddi rəqib çıxır? - Venger qərar verməyə hazırlaşır", 150, imageUrl="https://fanat.az/v.jpg",
                        summary="Arsen Venger FIFA prezidenti seçkilərində namizəd ola bilər.")
        card["alts"] = [updater._compact_alt(self.row(s, venger, m)) for s, m in (("Olke.az", 155), ("Konkret.az", 117), ("Azpolitika.info", 153), ("Oxu.az", 184))]
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, "GROUPS_FILE", pathlib.Path(tmp) / "groups.json"), \
                patch.object(updater, "CACHE_DIR", pathlib.Path(tmp)), patch.object(updater, "read_feed", lambda *a, **k: [json.loads(json.dumps(card))]):
            for _ in range(3):
                updater.compute_groups()
                shown = updater.apply_groups([dict(card, alts=[])])
                self.assertEqual(len(shown), 1)
                self.assertEqual(len(shown[0].get("alts") or []), 4, shown)

    def test_a_card_led_by_an_absorbed_row_is_bound_to_the_row_in_the_feed(self):
        lead = self.row("APA", "Bakıda yeni metro stansiyası istifadəyə verildi", 30, imageUrl="https://apa.az/m.jpg", summary="Uzun xülasə " * 5)
        card = self.row("Report", "Bakıda yeni metro stansiyası istifadəyə verilib", 20)
        card["alts"] = [updater._compact_alt(lead)]
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, "GROUPS_FILE", pathlib.Path(tmp) / "groups.json"), \
                patch.object(updater, "CACHE_DIR", pathlib.Path(tmp)), patch.object(updater, "read_feed", lambda *a, **k: [json.loads(json.dumps(card))]):
            updater.compute_groups()
            groups = json.loads((pathlib.Path(tmp) / "groups.json").read_text(encoding="utf-8"))
        self.assertEqual(list(groups), [card["sourceUrl"]])
        self.assertEqual([x["sourceUrl"] for x in groups[card["sourceUrl"]]], [lead["sourceUrl"]])

    def test_a_site_repeating_its_own_headline_is_shown_once(self):
        title = "Azərbaycan, Gürcüstan, Bolqarıstan və Türkiyə \"təmiz enerji\" sazişi imzalayacaqlar"
        first, again = self.row("Report", title, 80), {**self.row("Report", title, 15), "sourceUrl": "https://report.az/yeni"}
        other = self.row("Sia.az", title, 90)
        feed = [again, first, other]
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, "GROUPS_FILE", pathlib.Path(tmp) / "groups.json"), \
                patch.object(updater, "CACHE_DIR", pathlib.Path(tmp)), patch.object(updater, "read_feed", lambda *a, **k: [dict(r) for r in feed]):
            updater.compute_groups()
            shown = updater.apply_groups([dict(r) for r in feed])
        self.assertEqual(len(shown), 1, shown)
        self.assertEqual(sorted([shown[0]["source"], *(x["source"] for x in shown[0]["alts"])]), ["Report", "Sia.az"])


class DateAndFilterTest(unittest.TestCase):
    def test_dates_are_normalised_to_utc_and_naive_means_baku(self):
        self.assertEqual(updater._to_iso("Mon, 27 Oct 2026 13:50:00 +0400"), "2026-10-27T09:50:00+00:00")
        self.assertEqual(updater._to_iso("2026-10-27T13:50:00"), "2026-10-27T09:50:00+00:00")
        self.assertEqual(updater._to_iso("2026-10-27T09:50:00Z"), "2026-10-27T09:50:00+00:00")
        self.assertIsNotNone(updater._parse_dt("2026-10-27T13:50:00").tzinfo)

    def test_foreign_sources_do_not_cover_the_azerbaijani_state(self):
        world = next(iter(updater.WORLD_SOURCES))
        self.assertTrue(updater.foreign_about_azerbaijan(world, "siyaset", "Bahçeli'den Azerbaycan-Türkiye mesajı"))
        self.assertTrue(updater.foreign_about_azerbaijan(world, "dunya", "Президент Азербайджана принял делегацию"))
        self.assertFalse(updater.foreign_about_azerbaijan("Match TV", "idman", "Qarabağ Avropa Liqasında qalib gəldi"))
        self.assertFalse(updater.foreign_about_azerbaijan("APA", "siyaset", "Azərbaycan Prezidenti qəbul edib"))
        self.assertFalse(updater.foreign_about_azerbaijan(world, "dunya", "Bakırköy'de kaza"))

    def test_negative_filter_needs_an_explicit_name_and_skips_official_sources(self):
        self.assertTrue(updater.is_negative_about_leadership("İlham Əliyev tənqid olundu", "", "Trend"))
        self.assertFalse(updater.is_negative_about_leadership("Fransa prezidenti etiraz aksiyası ilə üzləşdi", "", "Trend"))
        self.assertFalse(updater.is_negative_about_leadership("Prezident tənqid olundu", "", "Trend"))  # ümumi «prezident» sözü kifayət deyil
        self.assertFalse(updater.is_negative_about_leadership("İlham Əliyev korrupsiyaya qarşı fərman imzalayıb", "", "Prezident.az"))

    def test_strong_filter_covers_state_institutions_and_opposition_framing(self):
        neg = updater.is_negative_about_leadership
        self.assertTrue(neg("Hakimiyyət jurnalistlərə təzyiq göstərir", "", "Trend"))
        self.assertTrue(neg("Milli Məclisin qərarı tənqid olundu", "", "APA"))
        self.assertTrue(neg("Birinci vitse-prezidentin fondu ittiham edildi", "", "Oxu.az"))
        self.assertTrue(neg("Hüquq müdafiəçiləri siyasi məhbusların azadlığını tələb edir", "", "Trend"))  # rəhbərlik adı olmadan da
        self.assertTrue(neg("Милли Шура провела митинг", "Оппозиция", "Vesti.az"))
        self.assertTrue(neg("Baku authorities accused of crackdown", "", "Azernews"))
        self.assertTrue(neg("Aliyev yönetimi eleştirildi", "", "Hürriyet"))
        self.assertFalse(neg("Hakimiyyət yeni sosial paketi təsdiqlədi", "", "Trend"))
        self.assertFalse(neg("Fransa hökuməti istefaya çağırılıb", "", "Trend"))
        self.assertFalse(neg("Milli Məclis yeni qanun qəbul etdi", "", "APA"))
        self.assertNotIn("Meydan TV", [f[0] for f in updater.FEEDS])

    def test_same_event_with_different_headlines_becomes_one_card(self):
        # 28.10.2026: eyni istefa 7 mənbədə 7 fərqli başlıqla (ad da fərqli yazılıb) — bir kart olmalıdır
        base = {"category": "gundem", "lang": "az", "imageUrl": None}
        rows = [
            ("Olke.az", "16:52", "Pərviz Abubəkirov İŞDƏN ÇIXARILDI", "Səhiyyə Nazirliyinin mətbuat xidmətinin rəhbəri Pərviz Abubəkirov vəzifəsindən ayrılıb."),
            ("Metbuat", "16:47", "Pərviz Abubəkirov işdən ayrıldı", "Səhiyyə Nazirliyinin mətbuat xidmətinin rəhbəri Pərviz Abubəkirov vəzifəsindən ayrılıb."),
            ("Reyting.az", "16:26", "Səhiyyə Nazirliyinin mətbuat katibi vəzifədən çıxarılıb", ""),
            ("Axar.az", "15:12", "Bu nazirliyin mətbuat xidmətinin rəhbəri işdən çıxarıldı", "Pərviz Abubəkirov"),
            ("Aznews.az", "15:03", "Pərviz Əbubəkirov vəzifəsindən çıxarıldı", ""),
            ("Anews.az", "14:49", "Səhiyyə Nazirliyinin mətbuat xidmətinin rəhbəri vəzifəsindən azad edilib", "Səhiyyə Nazirliyinin mətbuat xidmətinin rəhbəri Pərviz Abubəkirov vəzifəsindən azad edilib."),
            ("Bizim.Media", "14:32", "Pərviz Abubəkirov 8 ildən sonra vəzifəsindən AYRILDI", "Səhiyyə Nazirliyinin mətbuat xidmətinin rəhbəri Pərviz Abubəkirov vəzifəsindən ayrılıb."),
        ]
        arts = [dict(base, source=s, title=t, summary=d, sourceUrl=f"https://{s}/{i}", publishedAt=f"2026-10-28T{hm}:00+00:00")
                for i, (s, hm, t, d) in enumerate(rows)]
        out = updater.group_duplicates(arts)
        self.assertEqual(len(out), 1)
        self.assertEqual(len(out[0]["alts"]), 6)
        # fərqli hadisələr birləşmir: başqa şəxsin təyinatı, eyni nazirlikdə başqa xəbər
        other = [dict(base, source="APA", title="Elçin Məmmədov Səhiyyə Nazirliyinə müavin təyin edilib", summary="",
                      sourceUrl="https://apa/1", publishedAt="2026-10-28T15:30:00+00:00"),
                 dict(base, source="Report", title="Səhiyyə Nazirliyi qrip mövsümü ilə bağlı xəbərdarlıq edib", summary="",
                      sourceUrl="https://report/1", publishedAt="2026-10-28T15:40:00+00:00")]
        self.assertEqual(len(updater.group_duplicates(arts + other)), 3)
        self.assertTrue(updater._edits1("abubekirov", "ebubekirov") and not updater._edits1("abubekirov", "memmedov"))

    def test_paraphrased_school_stories_merge_but_generic_daily_events_do_not(self):
        # 28.10.2026, Təhsil: eyni hücum 6 mənbədə 6 başlıqla (sinonimlər: jurnalist/media, döydü/hücum/zorakılıq)
        base = {"category": "tehsil", "lang": "az", "imageUrl": None}
        summ = "Bakının Yasamal rayonunda yerləşən 225 saylı orta məktəbdə REAL TV-nin əməkdaşlarına hücum olub."
        rows = [
            ("Lent.az", "18:08", "Bakıda intihar edən məktəblinin yaxınları jurnalistləri döydü, saxlanılanlar var", ""),
            ("Bizim.Media", "18:00", "Bakıda məktəbdə jurnalistlərə hücum oldu - ANBAAN VİDEO", summ),
            ("News24.az", "17:58", "“Real TV”nin əməkdaşlarını həmin məktəbin önündə döydülər - Video", summ),
            ("Teleqraf", "17:55", "Bakıda məktəbdə media nümayəndələrinə qarşı zorakılıq edildi", ""),
            ("Qafqazinfo", "17:48", "“Real TV”nin əməkdaşlarını həmin məktəbin öndündə döydülər", ""),
            ("Modern.az", "17:38", "225 nömrəli məktəbdə REAL TV-nin əməkdaşlarına hücum oldu - VİDEO", summ),
        ]
        arts = [dict(base, source=s, title=ti, summary=d, sourceUrl=f"https://{s}/{i}", publishedAt=f"2026-10-28T{hm}:00+00:00")
                for i, (s, hm, ti, d) in enumerate(rows)]
        out = updater.group_duplicates(arts)
        dump = [(o["source"], [x.get("source") for x in o.get("alts") or []]) for o in out]
        self.assertLessEqual(len(out), 3, dump)
        self.assertGreaterEqual(max(len(o.get("alts") or []) for o in out), 2, dump)
        # şagirdin ölümü: ortaq lövbər/anlayışlar olanlar birləşir
        death = [dict(base, source="Olke.az", title="Məktəbdə yıxılaraq həyatını itirən şagirdin anası da faciəli şəkildə ölübmüş",
                      summary="Bakının Yasamal rayonunda yerləşən 225 nömrəli tam orta məktəbdə həyatını itirən 7-ci sinif şagirdi.",
                      sourceUrl="https://olke/1", publishedAt="2026-10-28T17:42:00+00:00"),
                 dict(base, source="Xezerxeber", title="Faciəvi şəkildə həyatını itirən 7-ci sinif şagirdinin məktəb yoldaşları DANIŞDILAR - VİDEO",
                      summary="", sourceUrl="https://xezer/1", publishedAt="2026-10-28T16:45:00+00:00")]
        self.assertEqual(len(updater.group_duplicates(death)), 1)
        # eyni şagird haqqında lövbərsiz rakurslar (2+ xüsusi anlayış: şagird + məktəb / yıxılma) və hücum xəbərləri
        # (ortaq lövbərlər: Yasamal + 225) hamısı bir hadisə zənciridir — bir kart
        angles = [dict(base, source="Axar.az", title="Məktəbdə həyatını itirən şagirdlə bağlı yeni detallar", summary="Dadaşova",
                       sourceUrl="https://axar/1", publishedAt="2026-10-28T17:47:00+00:00"),
                  dict(base, source="Axar.az", title="Şagird pəncərədən yıxılıb öldü, psixoloqlar cəlb olundu", summary="Təhsil İdarəsi",
                       sourceUrl="https://axar/2", publishedAt="2026-10-28T17:05:00+00:00")]
        self.assertLessEqual(len(updater.group_duplicates(death + angles)), 2)
        self.assertLessEqual(len(updater.group_duplicates(arts + death + angles)), 4)
        # gündəlik ümumi hadisələr (qəza, həbs) lövbərsiz birləşmir
        generic = [dict(base, source="APA", title="Bakıda qəza: 2 nəfər ölüb", summary="", sourceUrl="https://apa/q1", publishedAt="2026-10-28T10:00:00+00:00"),
                   dict(base, source="Report", title="Bakıda avtobus qəzası: sürücü həlak olub", summary="", sourceUrl="https://report/q2", publishedAt="2026-10-28T11:00:00+00:00"),
                   dict(base, source="APA", title="Bakıda narkotik satan şəxs saxlanılıb", summary="", sourceUrl="https://apa/h1", publishedAt="2026-10-28T12:00:00+00:00"),
                   dict(base, source="Report", title="Bakıda oğurluq edən şəxs saxlanılıb", summary="", sourceUrl="https://report/h2", publishedAt="2026-10-28T12:30:00+00:00")]
        self.assertEqual(len(updater.group_duplicates(generic)), 4)
        self.assertEqual(" ".join(updater._concepts("Jurnalistlər döyüldü, şagird öldü").split()), "media zorakılıq , şagird ölüm")

    def test_event_grouping_does_not_snowball_unrelated_deaths_and_accidents(self):
        # 28.10.2026 canlıda «Ağır qəza» kartı 120 alternativ udmuşdu (İspaniya qatar qəzası + başsağlığı + Türkiyə qəzası +
        # məktəb hadisəsi + Şəmkir bıçaqlanma ...). Fərqli hadisələr ayrı qalmalı, rəsmi reaksiya hadisədən ayrı olmalıdır.
        base = {"category": "gundem", "lang": "az", "imageUrl": None}
        rows = [
            ("Sia.az", "14:54", "İspaniyada qatarlar toqquşdu: 68 nəfər öldü", ""),
            ("Bizim.Media", "15:07", "İspaniyada qatar qəzasında ölənlərin sayı 68-ə çatdı", ""),
            ("Olke.az", "15:30", "İlham Əliyev qatar qəzasına görə İspaniyaya başsağlığı verib", ""),
            ("Report", "15:35", "Prezident İlham Əliyev İspaniyada baş verən qatar qəzası ilə bağlı başsağlığı verib", ""),
            ("Moderator.az", "16:20", "Ağır qəza baş verdi - Ölən və yaralananlar var", "Türkiyənin Çorum şəhərinin Alaca rayonunda iki avtomobilin toqquşması nəticəsində 4 nəfər ölüb."),
            ("Qafqazinfo", "16:40", "Şəmkirdə 67 yaşlı kişi bıçaqlandı, şübhəli qonşusudur", ""),
            ("Konkret.az", "16:48", "Göygöldə evdən meyit tapıldı", "Göygöldə 62 yaşlı kişi bədbəxt hadisə nəticəsində ölüb."),
            ("Olke.az", "18:12", "Bakıda kişi evində ölü tapıldı", ""),
            ("Xezerxeber", "16:45", "Faciəvi şəkildə həyatını itirən 7-ci sinif şagirdinin məktəb yoldaşları DANIŞDILAR", ""),
        ]
        arts = [dict(base, source=s, title=ti, summary=d, sourceUrl=f"https://{s}/{i}", publishedAt=f"2026-10-28T{hm}:00+00:00")
                for i, (s, hm, ti, d) in enumerate(rows)]
        self.assertIn("reaksi", updater._event_sig(arts[2])[3])
        pairs = [(3, 1), (2, 1), (2, 0), (1, 0)]
        self.assertEqual([updater._same_event(arts[i], arts[j]) for i, j in pairs], [0, 0, 0, 1],
                         [sorted(updater._event_sig(arts[k])[3]) for k in (2, 1)])
        out = updater.group_duplicates(arts)
        dump = [(o["title"][:28], [x.get("title", "")[:28] for x in o.get("alts") or []]) for o in out]
        self.assertGreaterEqual(len(out), 7, dump)  # İspaniya qəzası, başsağlığı, Türkiyə, Şəmkir, Göygöl, Bakı, məktəb
        self.assertLessEqual(max(len(o.get("alts") or []) for o in out), 1, dump)
        crash = next(o for o in out if "68" in o["title"])
        self.assertFalse(any("başsağlığı" in (x.get("title") or "") for x in crash.get("alts") or []))
        self.assertTrue(any("başsağlığı" in o["title"] for o in out))
        self.assertEqual(updater._places("Göygöldə evdən meyit tapıldı. Məktəbdə hadisə"), {"goygol"})

    def test_unrelated_remembered_headlines_are_removed_but_verified_ones_survive(self):
        stamp = "2026-10-29T18:00:00+00:00"
        title = "Ceyhun Bayramov jesti ilə diqqət mərkəzinə düşdü"
        article = {"source": "Moderator.az", "sourceUrl": "https://moderator.az/a", "title": title,
                   "publishedAt": stamp, "alts": [
                       {"source": "Yenicag", "sourceUrl": "https://yenicag.az/b", "title": "Trampla Ərdoğan arasında telefon danışığı oldu", "publishedAt": stamp},
                       {"source": "Olke.az", "sourceUrl": "https://olke.az/c", "title": title, "publishedAt": stamp}]}
        result = updater.group_duplicates([article])[0]
        self.assertEqual([a["source"] for a in result["alts"]], ["Olke.az"])
        self.assertEqual(updater.detect_lang("Why President Ilham Aliyev skips the OTS Summit in Türkiye", "Azərbaycan Prezidenti haqqında xəbər", "az"), "en")

    def test_remembered_alternatives_are_bounded(self):
        # Əvvəlki dövrdən gələn 300 alternativ (köhnə qar topu) yenidən qoşulmur; pəncərə daxilindəkilər 20-yə qədər qalır
        base = {"category": "gundem", "lang": "az", "imageUrl": None, "summary": ""}
        old_alts = [{"source": f"S{i}", "sourceUrl": f"https://s{i}/x", "publishedAt": "2026-10-28T10:00:00+00:00"} for i in range(300)]
        a = dict(base, source="Azernews", title="President Ilham Aliyev visited the exhibition with family", sourceUrl="https://az/1",
                 publishedAt="2026-10-28T12:00:00+00:00", alts=old_alts)
        out = updater.group_duplicates([a])
        self.assertLessEqual(len(out[0].get("alts") or []), 20)
        self.assertNotIn("alts", out[0], "Opaque legacy alternatives cannot prove they report the same event")
        stale = [{"source": "T", "sourceUrl": "https://t/x", "publishedAt": "2026-10-20T10:00:00+00:00"}]
        b = dict(base, source="Report", title="Bakıda yeni metro stansiyası açıldı", sourceUrl="https://r/1",
                 publishedAt="2026-10-28T12:00:00+00:00", alts=stale)
        self.assertNotIn("alts", updater.group_duplicates([b])[0])

    def test_official_template_titles_do_not_merge_and_alts_never_repeat_a_primary(self):
        base = {"summary": "", "imageUrl": None, "category": "prezident", "lang": "az"}
        a = dict(base, source="Prezident.az", title="İlham Əliyev Niderlandın xarici işlər nazirini qəbul edib",
                 sourceUrl="https://president.az/az/articles/view/1", publishedAt="2026-10-26T08:05:00+00:00")
        b = dict(base, source="Prezident.az", title="İlham Əliyev Hindistanın xarici işlər nazirini qəbul edib",
                 sourceUrl="https://president.az/az/articles/view/2", publishedAt="2026-10-26T07:05:00+00:00")
        c = dict(base, source="APA", title="İlham Əliyev Niderlandın xarici işlər nazirini qəbul edib",
                 sourceUrl="https://apa.az/1", publishedAt="2026-10-26T08:30:00+00:00", imageUrl="x.jpg",
                 alts=[{"source": "Trend", "sourceUrl": "https://president.az/az/articles/view/2", "publishedAt": ""}])
        out = updater.group_duplicates([a, b, c])
        self.assertEqual(len(out), 2)  # Niderland və Hindistan ayrı qalır
        nid = next(x for x in out if "Niderland" in x["title"])
        self.assertEqual(nid["source"], "Prezident.az")  # rəsmi mənbə əsasdır
        self.assertEqual([x["sourceUrl"] for x in nid.get("alts", [])], ["https://apa.az/1"])  # əsas kartın ünvanı alt-da təkrarlanmır


class OfficialPrimaryTest(unittest.TestCase):
    def test_official_source_stays_primary_over_agency_copy(self):
        official = {"source": "Prezident.az", "imageUrl": None, "summary": "", "publishedAt": "2026-10-27T13:50:00+04:00"}
        agency = {"source": "Modern.az", "imageUrl": "x.jpg", "summary": "uzun xülasə " * 10, "publishedAt": "2026-10-27T14:00:00+04:00"}
        self.assertIs(updater._prefer_primary(agency, official), official)
        self.assertIs(updater._prefer_primary(official, agency), official)


class FootballTest(unittest.TestCase):
    def test_parse_pfl_builds_table_rounds_and_scorers(self):
        seasons = {"data": [{"id": 76, "title": "2026-2027", "leagues": [{"id": 52, "title": "Misli Premyer Liqası"}]}]}
        grid = {"data": [
            {"title": "Sabah", "logo": "s.png", "rate": {"o": 9, "q": 5, "h": 2, "m": 2, "vq": 12, "bq": 8, "tf": 4, "x": 17, "ordering": 2}},
            {"title": "Qarabağ", "logo": "q.png", "rate": {"o": 9, "q": 7, "h": 1, "m": 1, "vq": 18, "bq": 6, "tf": 12, "x": 22, "ordering": 1}},
        ]}
        tours = {"data": [
            {"title": "9", "is_current": 0, "games": [{"club_1": {"title": "Sabah"}, "club_2": {"title": "Qarabağ"}, "club_score_1": 0, "club_score_2": 0, "status": 3, "start_date": "25/10/2026 18:00", "stadion": {"title": "Bank Respublika Arena"}}]},
            {"title": "10", "is_current": 1, "games": [{"club_1": {"title": "Qəbələ"}, "club_2": {"title": "Qarabağ"}, "club_score_1": 0, "club_score_2": 0, "status": 0, "start_date": "31/10/2026 17:30", "stadion": None}]},
        ]}
        scorers = {"data": {"data": [{"club": {"title": "Şamaxı"}, "player": {"name": "Rikardo", "surname": "Apolinario"}, "value": "3"}]}}
        d = updater.parse_pfl(seasons, grid, tours, scorers)
        self.assertEqual([t["team"] for t in d["table"]], ["Qarabağ", "Sabah"])
        self.assertEqual(d["table"][0]["pos"], 1)
        self.assertEqual(d["table"][0]["pts"], 22)
        self.assertEqual(d["roundPlayed"], "9")
        self.assertEqual(d["roundNext"], "10")
        self.assertTrue(d["results"][0]["played"])
        self.assertEqual(d["results"][0]["date"], "2026-10-25T18:00+04:00")
        self.assertFalse(d["fixtures"][0]["played"])
        self.assertEqual(d["fixtures"][0]["home"], "Qəbələ")
        self.assertEqual(d["scorers"], [{"name": "Rikardo Apolinario", "club": "Şamaxı", "goals": 3}])
        self.assertEqual(d["league"], "Misli Premyer Liqası")


def wiki_row(pos, team, cells, extra="<td></td>", link=None):
    return (f'<tr><td style="background-color:#BBF3BB;">{pos}</td><th scope="row"><span class="flagicon"><a href="/x" title="Bayraq"><img/></a></span> '
            f'<a href="/wiki/x" title="{link or team}">{team}</a></th>' + "".join(f"<td>{c}</td>" for c in cells) + extra + "</tr>")


class WikiTablesTest(unittest.TestCase):
    HEAD = ('<tr><th>Pos</th><th>Team<div>vte</div></th><th><abbr>Pld</abbr></th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>GD</th><th>Pts</th>'
            '<th>Qualification or relegation</th></tr>')
    NOW = datetime.datetime(2026, 11, 1, tzinfo=datetime.timezone.utc)

    def good_rows(self):
        rows = [wiki_row(1, "Manchester City", [9, 7, 0, 2, 20, 10, "+10", 21], '<td rowspan="2">Qualification for the <a>Champions League</a></td>'),
                wiki_row(2, "Arsenal (C)", [9, 6, 3, 0, 17, 5, "+12", 21], "")]
        return rows + [wiki_row(n, f"Klub {n}", [8, 2, 2, 4, 5, 9, "−4", 8]) for n in range(3, 10)]

    def table(self, rows):
        return "<table>" + self.HEAD + "".join(rows) + "</table>"

    def page(self):
        return self.table(self.good_rows()) + "<p>Updated to match(es) played on 31 October 2026</p>"

    def test_football_table(self):
        rows = updater.parse_wiki(self.table(self.good_rows()), "football")[0]["rows"]
        self.assertEqual((rows[0]["team"], rows[0]["full"]), ("Man City", "Manchester City"))
        self.assertEqual(rows[1]["team"], "Arsenal")  # (C) işarəsi atılır
        marks = [wiki_row(1, "Bodø/Glimt", [8, 2, 2, 4, 5, 9, "−4", 8], ""), wiki_row(2, "Arsenal *", [8, 2, 2, 4, 5, 9, "−4", 8], "")]
        self.assertEqual([r["team"] for r in updater._wiki_table(self.table(marks), "football")], ["Bodø/Glimt", "Arsenal"])
        self.assertEqual((rows[0]["note"], rows[1]["note"]), ("Çempionlar Liqası", "Çempionlar Liqası"))  # birləşmiş xana
        self.assertNotIn("note", rows[2])
        self.assertEqual(rows[2]["gd"], -4)
        self.assertEqual(rows[0]["color"], "#BBF3BB")

    def test_flag_link_is_not_the_club_page(self):
        self.assertEqual(updater._wiki_table(self.table(self.good_rows()), "football")[0]["_page"], "Manchester City")

    def test_contradictory_table_is_rejected(self):
        for bad in (wiki_row(4, "Klub 4", [8, 9, 9, 9, 5, 9, "−4", 8]),  # oyunların cəmi
                    wiki_row(4, "Klub 4", [8, 2, 2, 4, 5, 9, "−4", 99]),  # xal
                    wiki_row(4, "Klub http://reklam.example/?a=1", [8, 2, 2, 4, 5, 9, "−4", 8]),  # ad
                    wiki_row(4, "Klub 3", [8, 2, 2, 4, 5, 9, "−4", 8])):  # eyni klub iki dəfə
            rows = self.good_rows()
            rows[3] = bad
            with self.assertRaises(ValueError):
                updater.parse_wiki(self.table(rows), "football")
        with self.assertRaises(ValueError):
            updater.parse_wiki(self.table(self.good_rows()[:4]), "football")  # sətir azdır

    def test_nba_uses_conference_tables_not_divisions(self):
        division = ('<table><tr><th>Atlantic Division</th><th>W</th><th>L</th><th>PCT</th><th>GP</th></tr>'
                    '<tr><td>Boston Celtics</td><td>4</td><td>1</td><td>.800</td><td>5</td></tr></table>')
        def conf(title):
            rows = "".join(f'<tr><td>{n}</td><td><a href="/x" title="2026–27 Klub{n} season">z – Şəhər Klub{n}</a></td><td>{9 - n}</td><td>{n}</td><td>.5</td><td>–</td><td>9</td></tr>' for n in range(1, 9))
            return f'<table><tr><th colspan="7">{title}</th></tr><tr><th>#</th><th>Team</th><th>W</th><th>L</th><th>PCT</th><th>GB</th><th>GP</th></tr>{rows}</table>'
        groups = updater.parse_wiki(division + conf("Eastern Conference") + conf("Western Conference"), "basketball", updater.CONFERENCES)
        self.assertEqual([g["name"] for g in groups], ["Eastern Conference", "Western Conference"])
        first, second = groups[0]["rows"][:2]
        self.assertEqual((first["team"], first["full"]), ("Klub1", "Şəhər Klub1"))
        self.assertEqual(first["pct"], 0.889)
        self.assertEqual((first["gb"], second["gb"]), ("-", "1.0"))

    def test_asof_both_date_formats(self):
        self.assertEqual(updater.wiki_asof("Updated to match(es) played on 26 October 2026. Source"), "2026-10-26")
        self.assertEqual(updater.wiki_asof("Updated to match(es) played on October 31, 2026. Source"), "2026-10-31")
        self.assertEqual(updater.wiki_asof("cədvəl"), "")

    def test_season_title_turns_over_in_july(self):
        june = datetime.datetime(2027, 6, 30, tzinfo=datetime.timezone.utc)
        july = datetime.datetime(2027, 7, 1, tzinfo=datetime.timezone.utc)
        self.assertEqual(updater._wiki_title("{s} La Liga", june), "2026–27 La Liga")
        self.assertEqual(updater._wiki_title("{s} La Liga", july), "2027–28 La Liga")
        self.assertEqual(updater._wiki_title("{y} Major League Soccer season", july), "2027 Major League Soccer season")

    def test_failed_league_keeps_old_table_and_goes_stale_after_three_hours(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = pathlib.Path(tmp) / "sports.json"
            now = datetime.datetime.now(datetime.timezone.utc)
            recent = {"id": "eng.1", "groups": [{"rows": []}], "at": (now - datetime.timedelta(hours=1)).isoformat()}
            late = {"id": "esp.1", "groups": [{"rows": []}], "at": (now - datetime.timedelta(hours=4)).isoformat()}
            path.write_text(json.dumps({"updatedAt": (now - datetime.timedelta(hours=1)).isoformat(), "leagues": [recent, late]}), encoding="utf-8")
            with patch.object(updater, "SPORTS_FILE", path), patch.object(updater, "OUT_DIR", pathlib.Path(tmp)), \
                    patch.object(updater, "_wiki_api", side_effect=OSError("şəbəkə")):
                updater.update_sports()
            by = {l["id"]: l for l in json.loads(path.read_text(encoding="utf-8"))["leagues"]}
            self.assertNotIn("stale", by["eng.1"])
            self.assertTrue(by["esp.1"]["stale"])

    def test_many_new_names_in_the_same_season_are_refused(self):
        prev = {"season": "2026/27", "sec": 7, "groups": [{"rows": [{"team": "Köhnə"}]}]}
        with patch.object(updater, "_wiki_api", return_value={"parse": {"text": self.page()}}):
            with self.assertRaises(ValueError):
                updater._wiki_league(updater.WIKI_LEAGUES[0], prev, self.NOW)

    def test_league_gets_logos_and_keeps_known_ones(self):
        def api(query):
            if "pageimages" in query:
                return {"query": {"pages": [{"title": "Arsenal (C)", "thumbnail": {"source": "https://upload.wikimedia.org/a.png?utm=1"}}]}}
            return {"parse": {"text": self.page()}}
        prev = {"sec": 7, "groups": [{"rows": [{"team": "Man City", "full": "Manchester City", "logo": "https://upload.wikimedia.org/mc.png"},
                                               {"team": "Klub 3", "logo": ""}]}]}
        with patch.object(updater, "_wiki_api", side_effect=api):
            league = updater._wiki_league(updater.WIKI_LEAGUES[0], prev, self.NOW)
        rows = league["groups"][0]["rows"]
        self.assertEqual(rows[0]["logo"], "https://upload.wikimedia.org/mc.png")
        self.assertEqual(rows[1]["logo"], "https://upload.wikimedia.org/a.png")
        self.assertEqual(rows[2]["logo"], "")  # şəkli tapılmayan klub boş qalır
        self.assertNotIn("_page", rows[0])
        self.assertNotIn("full", rows[1])
        self.assertEqual((league["asof"], league["season"]), ("2026-10-31", "2026/27"))


class TeamPagesTest(unittest.TestCase):
    def test_slug_matches_the_browser_cases(self):
        # tests/browser-logic.test.cjs eyni nümunələri teamSlug üçün yoxlayır: ünvanlar eyni qalmalıdır.
        for name, slug in [("Qarabağ", "qarabag"), ("Araz-Naxçıvan", "araz-naxcivan"), ("İmişli", "imisli"), ("Əvəzedicilər", "evezediciler"), ("Türkiyə", "turkiye"),
                           ("İngiltərə", "ingiltere"), ("ÇL", "cl"), ("I Liqa", "i-liqa"), ("II Liqa", "ii-liqa"), ("Bodo/Glimt", "bodo-glimt"), ("Atlético Madrid", "atletico-madrid"), ("Fenerbahçe", "fenerbahce")]:
            self.assertEqual(updater.team_slug(name), slug)
        # assets/app.js AZ_LEAGUES-dən menyu keçidləri qurur: ünvanlar eyni qalmalıdır.
        self.assertEqual([s["id"] for s in updater._team_sources()], ["premyer-liqa", "i-liqa", "ii-liqa", "kubok", "evezediciler"])

    def test_pfl_league_holds_the_whole_season(self):
        season = {"title": "2026-2027", "leagues": [{"title": "Misli Premyer Liqası"}]}
        grid = {"data": [{"title": "Qarabağ", "logo": "https://pfl.az/q.png", "rate": {"ordering": 1, "o": 1, "q": 1, "x": 3}}]}
        tours = {"data": [
            {"title": "1", "games": [{"club_1": {"title": "Qarabağ", "logo": "https://pfl.az/q.png"}, "club_2": {"title": "Şəfa", "logo": "https://pfl.az/s.png"}, "club_score_1": 2, "club_score_2": 0, "status": 3, "start_date": "14/08/2026 19:30", "stadion": {"title": "Stadion"}}]},
            {"title": "2", "games": [{"club_1": {"title": "Şəfa"}, "club_2": {"title": "Qarabağ"}, "club_score_1": 0, "club_score_2": 0, "status": 0, "start_date": "21/08/2026 19:30"},
                                     {"club_1": {}, "club_2": {"title": "Qarabağ"}, "status": 0, "start_date": ""}]}]}
        teams, groups, games = updater.parse_pfl_team_league(season, grid, tours)
        self.assertEqual(sorted(teams), ["qarabag", "sefa"])
        self.assertEqual(teams["sefa"]["logo"], "https://pfl.az/s.png", "cədvəldə olmayan rəqibin loqosu oyundan gəlir")
        self.assertEqual(groups[0]["rows"][0]["team"], "qarabag")
        self.assertEqual(len(games), 2, "püşkü atılmamış oyun yazılmır")
        self.assertEqual((games[0]["hs"], games[0]["as"], games[0]["round"]), (2, 0, "1"))
        self.assertNotIn("hs", games[1], "oynanmamış oyunda 0:0 göstərilmir")
        self.assertEqual(updater.parse_pfl_team_league(season, {}, {"data": []})[1], [], "kubokda cədvəl yoxdur")

    def test_refresh_is_faster_only_while_a_game_may_be_running(self):
        now = datetime.datetime(2026, 11, 8, 14, 0, tzinfo=datetime.timezone.utc)
        ago = lambda minutes: (now - datetime.timedelta(minutes=minutes)).isoformat()
        running = {"games": [{"date": "2026-11-08T17:00+04:00", "played": False}]}
        quiet = {"games": [{"date": "2026-11-08T17:00+04:00", "played": True}, {"date": "", "played": False}, {"date": "2026-11-09T17:00+04:00", "played": False}]}
        self.assertTrue(updater._team_due({}, None, now))
        self.assertFalse(updater._team_due(running, ago(5), now))
        self.assertTrue(updater._team_due(running, ago(11), now))
        self.assertFalse(updater._team_due(quiet, ago(11), now))
        self.assertTrue(updater._team_due(quiet, ago(31), now))

    def run_step(self, tmp, fetch):
        # LIVE_LEAGUE_DIR da müvəqqəti qovluğa (2026-12-06): isti liqa olanda update_team_pages repo kökündə canli/ yaradırdı — test_pages_yayim
        # eyni nüsxədə növbəti qaçışda düşürdü. Eyni düzəliş aşağıdakı iki testdə.
        with patch.object(updater, "TEAM_DIR", pathlib.Path(tmp) / "futbol"), patch.object(updater, "LIVE_LEAGUE_DIR", pathlib.Path(tmp) / "canli"), patch.object(updater, "SPORTS_FILE", pathlib.Path(tmp) / "sports.json"), patch.object(updater, "_pfl_json", fetch), \
                patch.object(updater, "bbc_fetch", lambda *a: []), patch.object(updater, "card_sources", lambda *a: []), contextlib.redirect_stdout(io.StringIO()):  # canlı mənbələr test_canli_liqa-dadır
            updater.update_team_pages()
        return json.loads((pathlib.Path(tmp) / "futbol" / "index.json").read_text(encoding="utf-8"))

    def pfl_answer(self, url):
        if "/seasons" in url:
            return {"data": [{"id": 2, "title": "2026-2027", "leagues": [{"id": 20, "title": "Misli Premyer Liqası"}]}, {"id": 1, "title": "2025-2026", "leagues": [{"id": 10, "title": "Misli Premyer Liqası"}]}]}
        if "/grid" in url:
            return {"data": [{"title": "Qarabağ", "rate": {"ordering": 1, "x": 3}}]}
        return {"data": [{"title": "1", "games": [{"club_1": {"title": "Qarabağ"}, "club_2": {"title": "Şəfa"}, "club_score_1": 1, "club_score_2": 0, "status": 3, "start_date": "14/08/2026 19:30"}]}]}

    def test_a_site_answering_403_is_not_asked_again_this_cycle(self):
        calls = []
        def denied(url):
            calls.append(url)
            raise updater.urllib.error.HTTPError(url, 403, "Access Denied", {}, None)
        with tempfile.TemporaryDirectory() as tmp:
            index = self.run_step(tmp, denied)
            self.assertEqual(len(calls), 1, "rədd edəndə qalan liqalara sorğu getmir")
            self.assertEqual(sorted(index["checked"]), sorted(s["id"] for s in updater._team_sources()), "növbəti cəhd vaxtını gözləyir")
            self.assertEqual(index["leagues"], [])
            self.run_step(tmp, denied)
            self.assertEqual(len(calls), 1, "yarım saat sorğu yoxdur")

    def test_a_failed_league_keeps_its_old_file_and_an_unchanged_file_is_not_rewritten(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.run_step(tmp, self.pfl_answer)
            path = pathlib.Path(tmp) / "futbol" / "premyer-liqa.json"
            first = path.read_text(encoding="utf-8")
            written = path.stat().st_mtime_ns
            self.assertIn("qarabag", json.loads(first)["teams"])
            index = json.loads((path.parent / "index.json").read_text(encoding="utf-8"))
            index["checked"] = {}
            (path.parent / "index.json").write_text(json.dumps(index), encoding="utf-8")
            def down(url):
                raise TimeoutError()
            after = self.run_step(tmp, down)
            self.assertEqual(path.read_text(encoding="utf-8"), first)
            self.assertEqual(len(after["leagues"]), 5, "alınmayan liqa siyahıdan çıxmır")
            (path.parent / "index.json").write_text(json.dumps(index), encoding="utf-8")
            self.run_step(tmp, self.pfl_answer)
            self.assertEqual(path.stat().st_mtime_ns, written, "dəyişməyən fayl main-ə yazılmır")

    def test_past_seasons_are_written_one_per_cycle_and_listed_when_ready(self):
        with tempfile.TemporaryDirectory() as tmp:
            index = self.run_step(tmp, self.pfl_answer)
            folder = pathlib.Path(tmp) / "futbol"
            self.assertEqual(len(list(folder.glob("*-2025.json"))), 1)
            self.assertEqual([s["key"] for s in index["leagues"][0]["ready"]], ["2026", "2025"])
            self.assertEqual([s["key"] for s in index["leagues"][1]["ready"]], ["2026"], "faylı olmayan mövsüm seçicidə yoxdur")
            self.assertEqual(index["leagues"][4]["reserve"], True)
            self.assertNotIn("reserve", index["leagues"][0])

    def test_a_season_without_the_competition_is_not_asked_again(self):
        def answer(url):
            if "/seasons" in url or "/grid" in url:
                return self.pfl_answer(url)
            return {"data": []} if "league_id=10" in url else self.pfl_answer(url)
        no_table = lambda url: {"data": []} if "/grid" in url else answer(url)
        with tempfile.TemporaryDirectory() as tmp:
            index = {}
            for _ in range(6):
                index = self.run_step(tmp, no_table)
            self.assertEqual(sorted(index["empty"]), sorted(f"{s['id']}-2025" for s in updater._team_sources()))
            self.assertEqual(list((pathlib.Path(tmp) / "futbol").glob("*-2025.json")), [])

    def test_team_files_are_written_only_by_the_slow_cycle(self):
        # QIRMIZI XƏTT 1 və 3: şəbəkə sorğusu 60 saniyəlik dövrəyə düşməsin, baş səhifənin faylları böyüməsin.
        source = pathlib.Path(updater.__file__).read_text(encoding="utf-8")
        self.assertEqual(re.findall(r"\bupdate_team_pages\b", source).count("update_team_pages"), 2, "tərif və slow_cycle")
        self.assertIn("update_archive, update_team_pages]", inspect.getsource(updater.slow_cycle), "yavaş dövrənin son addımıdır: digər addımları gözlətmir")
        self.assertNotIn("team", inspect.getsource(updater.run_fast))
        self.assertLessEqual(updater.TEAM_BUDGET_S, 30)


class WorldTeamPagesTest(unittest.TestCase):
    LEAGUE = {"id": "tur.1", "sport": "football", "name": "Süper Liq", "short": "Türkiyə", "season": "2026/27", "asof": "2026-10-26", "at": "2026-11-01T09:00:00+00:00", "url": "https://en.wikipedia.org/wiki/x",
              "groups": [{"name": "", "rows": [{"team": "Galatasaray", "logo": "g.png", "pos": 1, "p": 9, "w": 7, "d": 1, "l": 1, "gf": 19, "ga": 12, "gd": 7, "pts": 22},
                                               {"team": "Beşiktaş", "full": "Beşiktaş JK", "logo": "", "pos": 2, "p": 9, "w": 5, "d": 1, "l": 3, "gf": 10, "ga": 9, "gd": 1, "pts": 16, "note": "Avropa Liqası", "color": "#BBF3BB"}]}]}

    def test_league_file_from_the_table(self):
        doc = updater.team_world_league(self.LEAGUE)
        self.assertEqual((doc["id"], doc["key"], doc["source"], doc["games"]), ("turkiye", "2026", "Vikipediya", []))
        self.assertEqual(doc["teams"]["galatasaray"], {"name": "Galatasaray", "logo": "g.png"})
        self.assertEqual(doc["teams"]["besiktas-jk"]["short"], "Beşiktaş")
        rows = doc["groups"][0]["rows"]
        self.assertEqual([r["team"] for r in rows], ["galatasaray", "besiktas-jk"])
        self.assertNotIn("logo", rows[0])
        self.assertEqual(rows[1]["note"], "Avropa Liqası")

    def test_conference_names_are_azerbaijani(self):
        nba = dict(self.LEAGUE, sport="basketball", short="NBA", groups=[{"name": "Eastern Conference", "rows": []}])
        self.assertEqual(updater.team_world_league(nba)["groups"][0]["name"], "Şərq konfransı")

    def test_world_leagues_join_the_index_without_any_request(self):
        with tempfile.TemporaryDirectory() as tmp:
            sports, team_dir = pathlib.Path(tmp) / "sports.json", pathlib.Path(tmp) / "futbol"
            sports.write_text(json.dumps({"leagues": [self.LEAGUE]}), encoding="utf-8")
            with patch.object(updater, "SPORTS_FILE", sports), patch.object(updater, "TEAM_DIR", team_dir), patch.object(updater, "LIVE_LEAGUE_DIR", pathlib.Path(tmp) / "canli"), \
                    patch.object(updater, "_team_sources", return_value=[]), patch.object(updater, "fetch", side_effect=AssertionError("şəbəkə")):
                updater.update_team_pages()
            index = json.loads((team_dir / "index.json").read_text(encoding="utf-8"))
            league = index["leagues"][0]
            self.assertEqual((league["id"], league["sport"], league["teams"]), ("turkiye", "football", ["galatasaray", "besiktas-jk"]))
            self.assertEqual(league["ready"], [{"key": "2026", "label": "2026/27"}])
            self.assertEqual(index["checked"]["turkiye"], self.LEAGUE["at"])
            self.assertTrue((team_dir / "turkiye.json").exists())


class OpenLigaTeamPagesTest(unittest.TestCase):
    # Vikipediya cədvəli (sports.json): Bayern və Dortmund bir oyun oynayıb, Stuttgart oynamayıb.
    ROWS = [{"team": "Bayern", "full": "Bayern Munich", "logo": "b.png", "pos": 1, "p": 1, "w": 1, "d": 0, "l": 0, "gf": 5, "ga": 1, "gd": 4, "pts": 3, "note": "Çempionlar Liqası", "color": "#BBF3BB"},
            {"team": "VfB Stuttgart", "logo": "s.png", "pos": 2, "p": 0, "w": 0, "d": 0, "l": 0, "gf": 0, "ga": 0, "gd": 0, "pts": 0},
            {"team": "Dortmund", "full": "Borussia Dortmund", "logo": "d.png", "pos": 3, "p": 1, "w": 0, "d": 0, "l": 1, "gf": 1, "ga": 5, "gd": -4, "pts": 0, "note": "Aşağı liqa", "color": "#FFBBBB"}]
    LEAGUE = {"sport": "football", "name": "Bundesliqa", "short": "Almaniya", "season": "2026/27", "asof": "2026-08-28", "at": "2026-11-01T09:00:00+00:00", "url": "https://en.wikipedia.org/wiki/x", "groups": [{"name": "", "rows": ROWS}]}

    @staticmethod
    def match(home, away, day, score=None, group=1, name="1. Spieltag", kinds=None):
        results = [{"resultTypeKind": "After90Minutes", "pointsTeam1": score[0], "pointsTeam2": score[1]}] if score else []
        return {"team1": {"teamId": home, "teamName": f"id{home}", "teamIconUrl": "https://example.org/logo.png"}, "team2": {"teamId": away, "teamName": f"id{away}"},
                "matchDateTimeUTC": f"2026-{day}T18:30:00Z", "matchIsFinished": bool(score), "matchResults": results + (kinds or []), "group": {"groupName": name, "groupOrderID": group}}

    def test_addresses_are_the_table_addresses(self):
        # Ünvanlar sports.json-dakı addan gəlir: PR #69-un menyusu və cədvəli eyni səhifəyə aparır.
        self.assertEqual(sorted(updater._OPENLIGA_LEAGUES), ["almaniya", "cl"])
        doc = updater.team_world_league(self.LEAGUE)
        teams, _games = updater.parse_openliga([self.match(40, 7, "08-28"), self.match(16, 8798, "08-29")])
        self.assertEqual(doc["id"], "almaniya")
        self.assertLessEqual(set(doc["teams"]), set(teams), "cədvəlin hər klubu oyunlarda eyni ünvanla")
        self.assertIn("sabah", teams, "Sabah Premyer Liqa səhifəsi ilə eyni ünvandadır")
        self.assertEqual(updater.team_slug(updater._OPENLIGA_CLUBS[4458][0]), "qarabag")

    def test_logos_are_not_taken_and_unknown_clubs_keep_the_source_name(self):
        teams, games = updater.parse_openliga([self.match(40, 999, "08-28", (5, 1))])
        self.assertEqual(teams["bayern-munich"], {"name": "Bayern Munich", "logo": ""}, "mənbənin loqosu lisenziyaya daxil deyil")
        self.assertEqual(teams["id999"]["name"], "id999")
        self.assertEqual((games[0]["date"], games[0]["hs"], games[0]["as"], games[0]["round"]), ("2026-08-28T18:30:00+00:00", 5, 1, "1"))

    def test_unfinished_game_shows_no_score_even_if_the_source_has_one(self):
        running = self.match(40, 7, "11-01", (1, 0))
        running["matchIsFinished"] = False
        _teams, games = updater.parse_openliga([running])
        self.assertEqual(games[0]["played"], False)
        self.assertNotIn("hs", games[0])

    def test_knockouts_keep_extra_time_and_stay_out_of_the_table(self):
        extra = [{"resultTypeKind": "AfterExtraTime", "pointsTeam1": 2, "pointsTeam2": 3}, {"resultTypeKind": "AfterPenalties", "pointsTeam1": 4, "pointsTeam2": 5}]
        teams, games = updater.parse_openliga([self.match(40, 7, "09-16", (1, 0)), self.match(40, 7, "12-01", (2, 2), 11, "Achtelfinale Rückspiele", extra), self.match(7, 40, "12-02", None, 9, "Unbekannte Runde")])
        self.assertEqual(updater.openliga_table(teams, games)[0]["p"], 1)
        ko = next(g for g in games if g.get("pen"))
        self.assertEqual((ko["hs"], ko["as"], ko["pen"], ko["round"]), (2, 3, "4:5", "1/8 final, cavab oyunu"))
        self.assertEqual(next(g for g in games if g["date"].startswith("2026-12-02"))["round"], "", "tanınmayan almanca ad sayta çıxmır")

    def test_table_breaks_ties_by_away_goals(self):
        teams, games = updater.parse_openliga([self.match(733, 40, "09-16", (2, 1)), self.match(2556, 40, "09-17", (1, 0)), self.match(40, 2556, "10-01", (2, 1)), self.match(40, 733, "10-02", (1, 0))])
        table = updater.openliga_table(teams, games)
        self.assertEqual([(r["pts"], r["gd"], r["gf"]) for r in table[1:]], [(3, 0, 2), (3, 0, 2)])
        self.assertEqual([r["team"] for r in table[1:]], ["manchester-united", "inter-milan"], "səfərdə qol vuran yuxarıda")

    def test_table_follows_the_games_only_when_they_are_newer_and_clubs_match(self):
        doc = updater.team_world_league(self.LEAGUE)
        same = [self.match(40, 7, "08-28", (5, 1)), self.match(16, 40, "11-20")]
        teams, games = updater.parse_openliga(same)
        kept = updater.team_world_with_games(doc, teams, games)
        self.assertEqual(kept["groups"], doc["groups"], "oyun sayı eynidir: cədvəl Vikipediyadan qalır")
        self.assertEqual(kept["asof"], "2026-08-28")
        self.assertEqual(kept["teams"]["bayern-munich"]["logo"], "b.png")
        self.assertEqual((kept["source_url"], kept["url"], kept["games"]), ("https://www.openligadb.de/", self.LEAGUE["url"], games))
        newer = same + [self.match(7, 16, "09-04", (3, 0), 2, "2. Spieltag")]
        teams, games = updater.parse_openliga(newer)
        fresh = updater.team_world_with_games(doc, teams, games)
        rows = fresh["groups"][0]["rows"]
        self.assertEqual([r["team"] for r in rows], ["bayern-munich", "borussia-dortmund", "vfb-stuttgart"])
        self.assertEqual((rows[1]["p"], rows[1]["pts"]), (2, 3))
        self.assertEqual(rows[0]["note"], "Çempionlar Liqası")
        self.assertEqual(rows[2]["note"], "Aşağı liqa", "zona yerin yanında qalır")
        self.assertEqual(fresh["asof"], "2026-09-04")
        teams, games = updater.parse_openliga(newer + [self.match(999, 40, "09-10", (0, 1), 3, "3. Spieltag")])
        self.assertEqual(updater.team_world_with_games(doc, teams, games)["groups"], doc["groups"], "tanınmayan klub var: Vikipediya cədvəli toxunulmur")

    def run_step(self, tmp, answer, league=None):
        folder = pathlib.Path(tmp)
        (folder / "sports.json").write_text(json.dumps({"leagues": [league or self.LEAGUE]}), encoding="utf-8")
        with patch.object(updater, "TEAM_DIR", folder / "futbol"), patch.object(updater, "LIVE_LEAGUE_DIR", folder / "canli"), patch.object(updater, "SPORTS_FILE", folder / "sports.json"), patch.object(updater, "_team_sources", lambda: []), \
                patch.object(updater, "_openliga_json", answer), patch.object(updater, "_wiki_api", lambda q: {"parse": {"wikitext": ""}}), \
                patch.object(updater, "bbc_fetch", lambda *a: []), patch.object(updater, "card_sources", lambda *a: []), contextlib.redirect_stdout(io.StringIO()):
            updater.update_team_pages()
        return json.loads((folder / "futbol" / "index.json").read_text(encoding="utf-8"))

    def rewind(self, tmp, minutes=None, expired=False):
        path = pathlib.Path(tmp) / "futbol" / "index.json"
        index = json.loads(path.read_text(encoding="utf-8"))
        now = datetime.datetime.now(datetime.timezone.utc)
        for state in index["openliga"].values():
            state["checked"] = (now - datetime.timedelta(minutes=minutes if minutes is not None else 600)).isoformat(timespec="seconds")
            if expired and "until" in state:
                state["until"] = (now - datetime.timedelta(minutes=1)).isoformat()
        path.write_text(json.dumps(index), encoding="utf-8")

    def test_games_join_the_table_file_and_the_index(self):
        answer = lambda path: [self.match(40, 7, "08-28", (5, 1)), self.match(16, 40, "11-20")] if path == "getmatchdata/bl1/2026" else []
        with tempfile.TemporaryDirectory() as tmp:
            index = self.run_step(tmp, answer)
            doc = json.loads((pathlib.Path(tmp) / "futbol" / "almaniya.json").read_text(encoding="utf-8"))
        self.assertEqual(len(doc["games"]), 2)
        self.assertEqual(doc["groups"][0]["rows"][0]["team"], "bayern-munich")
        league = index["leagues"][0]
        self.assertFalse(league["source"].startswith("Viki"), "komanda.js oyunu olan yarışı buradan tanıyır")
        self.assertEqual([s["key"] for s in league["seasons"]], ["2026", "2025", "2024"])
        self.assertEqual(league["ready"], [{"key": "2026", "label": "2026/27"}], "faylı olmayan mövsüm seçicidə yoxdur")
        self.assertEqual(index["empty"], ["almaniya-2025"], "mənbədə olmayan mövsüm bir daha soruşulmur")

    def test_past_season_is_written_once_with_its_own_table(self):
        answer = lambda path: [self.match(40, 7, "08-28", (5, 1))]
        with tempfile.TemporaryDirectory() as tmp:
            index = self.run_step(tmp, answer)
            past = json.loads((pathlib.Path(tmp) / "futbol" / "almaniya-2025.json").read_text(encoding="utf-8"))
        self.assertEqual((past["key"], past["season"], past["groups"][0]["rows"][0]["team"]), ("2025", "2025/26", "bayern-munich"))
        self.assertEqual([s["key"] for s in index["leagues"][0]["ready"]], ["2026", "2025"])

    def test_quiet_league_is_asked_a_few_times_a_day_and_live_one_cheaply(self):
        now = datetime.datetime.now(datetime.timezone.utc)
        calls = []
        running = self.match(40, 7, "01-01")
        running["matchDateTimeUTC"] = (now - datetime.timedelta(hours=1)).strftime("%Y-%m-%dT%H:%M:00Z")
        def answer(path):
            calls.append(path)
            return "2026-11-01T10:00:00" if path.startswith("getlastchangedate") else [running] if path.endswith("2026") else []
        with tempfile.TemporaryDirectory() as tmp:
            self.run_step(tmp, answer)
            calls.clear()
            self.rewind(tmp, 5)
            self.run_step(tmp, answer)
            self.assertEqual(calls[0], "getlastchangedate/bl1/2026/1", "oyun gedəndə əvvəl ucuz sorğu")
            self.assertIn("getmatchdata/bl1/2026", calls, "dəyişmə vaxtı yeni: tam siyahı")
            calls.clear()
            self.rewind(tmp, 5)
            self.run_step(tmp, answer)
            self.assertEqual(calls, ["getlastchangedate/bl1/2026/1"], "dəyişməyibsə tam siyahı istənmir")
        at = datetime.datetime(2026, 11, 8, 14, 0, tzinfo=datetime.timezone.utc)
        ago = lambda hours: (at - datetime.timedelta(hours=hours)).isoformat()
        quiet = {"games": [{"date": "2026-11-20T18:30:00+00:00", "played": False}]}
        self.assertFalse(updater._team_due(quiet, ago(5), at, **updater.OPENLIGA_DUE))
        self.assertTrue(updater._team_due(quiet, ago(6), at, **updater.OPENLIGA_DUE))
        late = {"games": [{"date": "2026-11-08T09:00:00+00:00", "played": False}]}
        self.assertFalse(updater._team_due(late, ago(1), at, **updater.OPENLIGA_DUE), "pəncərə bitib: nəticə növbəti sakit yoxlamada")

    def test_failure_keeps_the_games_and_waits_longer_each_time(self):
        now = datetime.datetime.now(datetime.timezone.utc)
        ok = lambda path: [self.match(40, 7, "08-28", (5, 1))]
        calls = []
        def busy(path):
            calls.append(path)
            raise updater.urllib.error.HTTPError(path, 429, "Too Many", {}, None)
        with tempfile.TemporaryDirectory() as tmp:
            self.run_step(tmp, ok)
            path = pathlib.Path(tmp) / "futbol" / "almaniya.json"
            self.rewind(tmp)
            after = self.run_step(tmp, busy)
            self.assertEqual(len(json.loads(path.read_text(encoding="utf-8"))["games"]), 1, "köhnə oyunlar qalır")
            self.assertEqual(after["openliga"]["almaniya"]["n"], 1)
            count = len(calls)
            self.rewind(tmp)
            self.run_step(tmp, busy)
            self.assertEqual(len(calls), count, "gözləmə bitməyib: sorğu yoxdur")
            self.rewind(tmp, expired=True)
            again = self.run_step(tmp, busy)
            self.assertEqual(again["openliga"]["almaniya"]["n"], 2)
            self.assertGreater(datetime.datetime.fromisoformat(again["openliga"]["almaniya"]["until"]) - now, datetime.timedelta(minutes=15), "gözləmə artır")
            self.rewind(tmp, expired=True)
            self.assertNotIn("until", self.run_step(tmp, ok)["openliga"]["almaniya"])

    def test_source_that_never_answered_leaves_the_table_page_as_it_was(self):
        def down(path):
            raise TimeoutError()
        with tempfile.TemporaryDirectory() as tmp:
            index = self.run_step(tmp, down)
            doc = json.loads((pathlib.Path(tmp) / "futbol" / "almaniya.json").read_text(encoding="utf-8"))
        self.assertEqual((doc["source"], doc["games"]), ("Vikipediya", []))
        self.assertEqual(index["leagues"][0]["source"], "Vikipediya")
        self.assertEqual(index["checked"]["almaniya"], self.LEAGUE["at"])

    SQUAD = """==Players==
===Current squad===
{{updated|1 October 2026}}
{{Fs start}}
{{Fs player|no=1|nat=GER|pos=GK|name=[[Manuel Neuer]]|other=[[Captain (association football)|captain]]}}
{{Fs player|no=2|nat=FRA|pos=DF|name=[[Dayot Upamecano|Upamecano]]<ref>x</ref>}}
{{football squad player|no=|nat=ENG|pos=FW|name=[[Harry Kane (footballer)|Harry Kane]]}}
{{Fs player|no=9|nat=ENG|pos=XX|name=Yanlış mövqe}}
{{Fs end}}
{{Fs start}}
{{Fs player|no=40|nat=GER|pos=MF|name=[[Başlıqsız İcarə]]}}
{{Fs end}}
===Out on loan===
{{Fs player|no=30|nat=GER|pos=MF|name=[[İcarədəki Oyunçu]]}}
==History==
"""

    def test_wiki_squad_reads_only_the_first_team_block(self):
        with patch.object(updater, "WIKI_SQUAD_SIZE", (1, 45)):
            rows = updater.parse_wiki_squad(self.SQUAD)
        self.assertEqual(rows, [{"no": "1", "pos": "gk", "name": "Manuel Neuer"}, {"no": "2", "pos": "df", "name": "Upamecano"}, {"no": "", "pos": "fw", "name": "Harry Kane"}])
        self.assertEqual(updater.parse_wiki_squad(self.SQUAD), [], "şübhəli sayda oyunçu yazılmır")
        self.assertEqual(updater.parse_wiki_squad("==History==\ntext"), [])

    def test_squads_are_asked_a_few_per_cycle_once_per_club_and_kept_on_failure(self):
        doc = lambda *ids: {"teams": {updater.team_slug(updater._OPENLIGA_CLUBS[i][0]): {} for i in ids}}
        now = datetime.datetime(2026, 11, 8, 14, 0, tzinfo=datetime.timezone.utc)
        asked = []
        def answer(query):
            asked.append(urllib.parse.parse_qs(query)["page"][0])
            return {"parse": {"wikitext": self.SQUAD}}
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, "TEAM_DIR", pathlib.Path(tmp)), patch.object(updater, "WIKI_SQUAD_SIZE", (1, 45)), patch.object(updater, "WIKI_SQUADS_PER_CYCLE", 2), \
                patch.object(updater, "_wiki_api", answer), contextlib.redirect_stdout(io.StringIO()):
            folder = pathlib.Path(tmp)
            (folder / "a.json").write_text(json.dumps(doc(40, 7, 8798)), encoding="utf-8")
            (folder / "b.json").write_text(json.dumps(doc(40, 16)), encoding="utf-8")
            updater.update_team_squads(["a", "b"], lambda: False, now)
            self.assertEqual(len(asked), 2, "dövrədə limit qədər")
            updater.update_team_squads(["a", "b"], lambda: False, now)
            ready = updater.update_team_squads(["a", "b"], lambda: False, now)
            self.assertEqual(sorted(asked), sorted(["FC Bayern Munich", "Borussia Dortmund", "VfB Stuttgart"]), "eyni klub iki yarışda bir dəfə; Sabahın keçidi yoxdur")
            self.assertEqual(ready, {"a": ["bayern-munich", "borussia-dortmund"], "b": ["bayern-munich", "vfb-stuttgart"]})
            self.assertEqual(json.loads((folder / "heyet-a.json").read_text(encoding="utf-8"))["teams"]["bayern-munich"]["wiki"], "FC Bayern Munich")
            asked.clear()
            def down(query):
                asked.append(query)
                raise TimeoutError()
            with patch.object(updater, "_wiki_api", down):
                later = now + datetime.timedelta(days=8)
                updater.update_team_squads(["a", "b"], lambda: False, later)
                self.assertEqual(json.loads((folder / "heyet-a.json").read_text(encoding="utf-8"))["teams"]["bayern-munich"]["players"][0]["name"], "Manuel Neuer", "köhnə heyət qalır")
                count = len(asked)
                updater.update_team_squads(["a", "b"], lambda: False, later + datetime.timedelta(hours=1))
                self.assertEqual(len(asked), count + 1, "alınmayanlar bir gün gözləyir, qalan klub soruşulur")


class CupGamesTest(unittest.TestCase):
    POOL = {"galatasaray": {"name": "Galatasaray", "logo": "g.png", "short": "Galatasaray"}, "besiktas": {"name": "Beşiktaş", "logo": "b.png"}, "real-madrid": {"name": "Real Madrid", "logo": ""},
            "inter-milan": {"name": "Inter Milan", "logo": ""}, "ac-milan": {"name": "AC Milan", "logo": ""}, "hull-city": {"name": "Hull City", "logo": ""}, "manchester-city": {"name": "Manchester City", "logo": ""}}
    PAGE = """==Rounds==
{| class="wikitable"
|}
==Second round==
===Matches===
{{Football box collapsible
|date= 15 September 2026
|time= 17:00
|team1= [[1923 Afyonkarahisar]] (5)
|score= 2–1
|report= https://example.org/a=b
|team2= '''[[Galatasaray S.K. (football)|Galatasaray]] (1)'''
|goals1= [[Burak|Özbakır]] {{goal|21}}
|stadium= [[Zafer Stadium|Zafer]]
|location= Afyonkarahisar
}}
==Quarter-finals==
{{footballbox
|date={{Start date|2027|2|4|df=y}}
|time=20:00 [[Time in Turkey|TRT]]
|team1=[[Beşiktaş J.K.|Beşiktaş]]
|score=
|report=
|team2=[[Galatasaray S.K. (football)|Galatasaray]]
}}
{{Football box collapsible
|date=5 February 2027
|time=19:00
|team1=Winner of Match 5
|score=
|team2=[[Beşiktaş J.K.|Beşiktaş]]
}}
==Semi-finals==
{{Football box collapsible
|date=10 March 2027
|team1=[[Real Madrid Castilla]]
|score=0–3 [[Walkover|w/o]]<ref name="x">Qərar 1–9</ref>
|penaltyscore=
|team2=Real Madrid
}}
{{Football box collapsible
|date=11 March 2027
|time=21:00
|team1=[[Beşiktaş J.K.|Beşiktaş]]
|score=1–1
|penaltyscore=4–3
|team2=[[Galatasaray S.K. (football)|Galatasaray]]
}}
{{Football box collapsible
|date=12 March 2027
|time=21:00
|team1=[[Beşiktaş J.K.|Beşiktaş]]
|score=Cancelled{{efn|Qərar 3–0}}
|team2=[[Galatasaray S.K. (football)|Galatasaray]]
}}
"""

    def test_cup_page_gives_games_rounds_and_local_time(self):
        teams, games = updater.cup_games(self.PAGE, self.POOL, "Europe/Istanbul")
        self.assertEqual(len(games), 5, "tərəfi bəlli olmayan qutu yazılmır")
        first = games[0]
        self.assertEqual((first["home"], first["away"], first["hs"], first["as"], first["played"]), ("1923-afyonkarahisar", "galatasaray", 2, 1, True))
        self.assertEqual(first["date"], "2026-09-15T17:00:00+03:00")
        self.assertEqual(first["round"], "2-ci mərhələ", "Matches başlığı mərhələni dəyişmir")
        self.assertEqual(first["stadium"], "Zafer")
        self.assertEqual(teams["galatasaray"]["logo"], "g.png", "liqadakı klubun loqosu və ünvanı")
        self.assertEqual(teams["1923-afyonkarahisar"], {"name": "1923 Afyonkarahisar", "logo": ""})
        later = games[1]
        self.assertEqual((later["round"], later["played"], later["date"]), ("1/4 final", False, "2027-02-04T20:00:00+03:00"))
        self.assertNotIn("hs", later)

    def test_cup_reserve_team_is_not_the_first_team_and_details_are_kept(self):
        _teams, games = updater.cup_games(self.PAGE, self.POOL, "Europe/Istanbul")
        walkover, pen, off = games[2], games[3], games[4]
        self.assertEqual((walkover["home"], walkover["away"], walkover["hs"], walkover["as"]), ("real-madrid-castilla", "real-madrid", 0, 3), "istinaddakı rəqəm hesab sayılmır")
        self.assertTrue(walkover["day"], "saat yoxdursa yalnız tarix")
        self.assertEqual(walkover["round"], "Yarımfinal")
        self.assertEqual(pen["pen"], "4–3")
        self.assertEqual((off["state"], off["why"]), ("off", "canc"), "ləğv edilən oyun təxirə salınan deyil")
        self.assertFalse(off["played"], "şərhdəki 3–0 hesab deyil")

    def test_cup_places_and_dates_without_a_year_or_a_single_day(self):
        self.assertEqual(updater._cup_name("1C–2B"), ("", ""), "hələ bəlli olmayan yer")
        self.assertEqual(updater._cup_name("AZ"), ("AZ", ""), "qısa klub adı qalır")
        self.assertEqual(updater._cup_kick({"date": "March 17", "time": "19:00"}, None, "2026"), ("2026-03-17T12:00:00+00:00", True))
        self.assertEqual(updater._cup_kick({"date": "4–5 February 2027", "time": "20:00"}, "Europe/Rome"), ("", False), "günü bəlli deyil")
        self.assertEqual(updater._cup_kick({"date": "March 17"}, None), ("", False), "il yoxdursa tarix uydurulmur")

    def test_cup_names_match_only_the_same_club(self):
        for name, page, want in [("Galatasaray", "Galatasaray S.K. (football)", "galatasaray"), ("Inter", "Inter Milan", "inter-milan"), ("Milan", "AC Milan", "ac-milan"),
                                 ("Real Madrid Castilla", "Real Madrid Castilla", None), ("City", "", None), ("Bursaspor", "Bursaspor", None)]:
            self.assertEqual(updater.cup_team(name, page, self.POOL), want, name)

    def test_cup_rounds(self):
        for head, want in [("First round", "1-ci mərhələ"), ("Third round proper", "3-cü mərhələ"), ("Round 5", "5-ci mərhələ"), ("Round of 16", "1/8 final"), ("Eighth-finals", "1/8 final"),
                           ("Quarter-finals", "1/4 final"), ("Semi-finals", "Yarımfinal"), ("Final", "Final"), ("Group stage (RPL path)", "Qrup mərhələsi"), ("Second qualifying round", "Təsnifat"), ("First preliminary round", "Təsnifat"), ("Quarterfinals", "1/4 final"), ("Semifinals", "Yarımfinal"),
                           ("Matches", None), ("Final stage", None), ("Group 1", None), ("Top scorers", None)]:
            self.assertEqual(updater._cup_round(head), want, head)

    def test_step_writes_the_file_keeps_old_data_and_limits_requests(self):
        now = datetime.datetime(2026, 11, 1, 12, tzinfo=datetime.timezone.utc)
        with tempfile.TemporaryDirectory() as tmp:
            folder = pathlib.Path(tmp)
            for lid in ("turkiye", "ingiltere", "ispaniya", "italiya"):
                (folder / f"{lid}.json").write_text(json.dumps({"teams": self.POOL}), encoding="utf-8")
            asked = []
            def answer(query):
                asked.append(query)
                return {"parse": {"wikitext": self.PAGE}}
            with patch.object(updater, "TEAM_DIR", folder), patch.object(updater, "_wiki_api", answer):
                checked = {}
                rows = updater.update_cups(checked, now, lambda: False)
                self.assertEqual(len(asked), updater.CUP_PER_CYCLE, "dövrədə sorğu həddi")
                self.assertEqual([r["id"] for r in rows], ["ingiltere-kuboku", "liqa-kuboku", "ispaniya-kuboku"])
                self.assertTrue(rows[0]["cup"])
                self.assertIn("galatasaray", rows[0]["teams"])
                doc = json.loads((folder / "ingiltere-kuboku.json").read_text(encoding="utf-8"))
                self.assertEqual((doc["key"], doc["season"], doc["groups"]), ("2026", "2026/27", []))
                self.assertEqual(doc["source"], "Vikipediya (kubok)", "liqanın Vikipediya keçidi ilə bir sətirdə qarışmır")
                self.assertIn("2026%E2%80%9327_FA_Cup", doc["url"])
                asked.clear()
                def broken(query):
                    asked.append(query)
                    raise OSError("şəbəkə")
                with patch.object(updater, "_wiki_api", broken), contextlib.redirect_stdout(io.StringIO()):
                    rows = updater.update_cups(checked, now + datetime.timedelta(hours=7), lambda: False)
                self.assertEqual(len(asked), updater.CUP_PER_CYCLE)
                self.assertEqual(len(rows), 3, "şəbəkə xətasında köhnə fayl qalır")

class WorldGamesTest(unittest.TestCase):
    NOW = datetime.datetime(2026, 11, 1, 12, tzinfo=datetime.timezone.utc)
    TEAMS = {"galatasaray": {"name": "Galatasaray"}, "amedspor": {"name": "Amedspor"}, "caykur-rizespor": {"name": "Çaykur Rizespor"}, "besiktas": {"name": "Beşiktaş"},
             "fenerbahce": {"name": "Fenerbahçe"}, "manchester-city": {"name": "Manchester City"}, "manchester-united": {"name": "Manchester United"}}

    def doc(self, games=(), lid="turkiye"):
        return {"id": lid, "key": "2026", "season": "2026/27", "teams": self.TEAMS, "games": list(games), "groups": [{"rows": [{"p": 9}]}]}

    def event(self, home="Galatasaray", away="Amed", home_score="2", away_score="1", status="FT", stamp="2026-10-26T16:00:00", rnd="9"):
        return {"strEvent": f"{home} vs {away}", "strHomeTeam": home, "strAwayTeam": away, "intHomeScore": home_score, "intAwayScore": away_score, "strStatus": status, "strTimestamp": stamp, "intRound": rnd, "strVenue": "Stad"}

    def test_names_map_to_table_clubs(self):
        self.assertEqual(updater.tsdb_team("Amed", self.TEAMS), "amedspor")
        self.assertEqual(updater.tsdb_team("Rizespor", self.TEAMS), "caykur-rizespor")
        self.assertEqual(updater.tsdb_team("Besiktas", self.TEAMS), "besiktas")
        self.assertIsNone(updater.tsdb_team("Manchester", self.TEAMS), "iki klubdan biri seçilmir")
        self.assertIsNone(updater.tsdb_team("Trabzonspor", self.TEAMS))

    def test_event_becomes_game(self):
        with contextlib.redirect_stdout(io.StringIO()):
            games = updater.tsdb_games([self.event(), self.event(away="Beşiktaş", home_score=None, away_score=None, status="NS", stamp="2026-11-20T16:00:00", rnd="12"),
                                        self.event(away="Fenerbahçe", home_score=None, away_score=None, status="Match Postponed"), self.event(away="Yad klub")], self.TEAMS)
        self.assertEqual(len(games), 3, "tanınmayan klubun oyunu yazılmır")
        self.assertEqual({k: games[0][k] for k in ("date", "home", "away", "played", "hs", "as", "round", "stadium")},
                         {"date": "2026-10-26T16:00:00+00:00", "home": "galatasaray", "away": "amedspor", "played": True, "hs": 2, "as": 1, "round": "9", "stadium": "Stad"})
        self.assertFalse(games[1]["played"])
        self.assertNotIn("hs", games[1], "oynanmamış oyunda hesab göstərilmir")
        self.assertEqual(games[2]["state"], "off")
        self.assertNotIn("why", games[2], "təxirə salınıb")
        with contextlib.redirect_stdout(io.StringIO()):
            rows = updater.tsdb_games([self.event(home_score=None, away_score=None, status=s) for s in ("CANC", "Cancelled", "ABD", "PST")], self.TEAMS)
        self.assertEqual([(g["state"], g.get("why")) for g in rows], [("off", "canc"), ("off", "canc"), ("off", "abd"), ("off", None)])

    def test_finished_round_is_never_asked_again(self):
        ago = lambda **k: (self.NOW - datetime.timedelta(**k)).isoformat()
        done = [{"played": True, "date": ago(days=9)}]
        waiting = [{"played": False, "date": ago(hours=3)}]
        soon = [{"played": False, "date": (self.NOW + datetime.timedelta(days=3)).isoformat()}]
        later = [{"played": False, "date": (self.NOW + datetime.timedelta(days=30)).isoformat()}]
        self.assertFalse(updater._tsdb_round_due(done, ago(days=300), self.NOW))
        self.assertTrue(updater._tsdb_round_due([], None, self.NOW))
        self.assertFalse(updater._tsdb_round_due(waiting, ago(minutes=29), self.NOW))
        self.assertTrue(updater._tsdb_round_due(waiting, ago(minutes=31), self.NOW))
        self.assertFalse(updater._tsdb_round_due(soon, ago(hours=5), self.NOW))
        self.assertTrue(updater._tsdb_round_due(soon, ago(hours=7), self.NOW))
        self.assertFalse(updater._tsdb_round_due(later, ago(days=6), self.NOW))
        self.assertTrue(updater._tsdb_round_due(later, ago(days=8), self.NOW))

    def test_requests_are_limited_and_stop_at_429(self):
        calls = []
        def answer(url, timeout=None, headers=None):
            calls.append(url)
            if len(calls) == 3:
                raise urllib.error.HTTPError(url, 429, "çox", {}, None)
            return json.dumps({"events": [self.event()]}).encode()
        stamps = {}
        with patch.object(updater, "fetch", answer), contextlib.redirect_stdout(io.StringIO()):
            fresh = updater.tsdb_refresh([self.doc()], stamps, self.NOW, lambda: False, sleep=lambda s: None)
        self.assertEqual(len(calls), 3, "429-dan sonra sorğu getmir")
        self.assertEqual(len(fresh["turkiye"]), 2)
        self.assertIn("s=2026-2027", calls[0])
        self.assertTrue(stamps["until"] > self.NOW.isoformat())
        calls.clear()
        with patch.object(updater, "fetch", answer):
            self.assertEqual(updater.tsdb_refresh([self.doc()], stamps, self.NOW, lambda: False, sleep=lambda s: None), {})
        self.assertEqual(calls, [], "gözləmə bitməyib")
        del stamps["until"]
        with patch.object(updater, "fetch", return_value=b'{"events":null}'), contextlib.redirect_stdout(io.StringIO()):
            updater.tsdb_refresh([self.doc()], stamps, self.NOW, lambda: False, sleep=lambda s: None)
        self.assertLessEqual(len(stamps["turkiye"]["rounds"]), 2 + updater.TSDB_PER_CYCLE, "bir dövrədə limitdən çox yox")

    def test_cup_qualifying_games_stay_out(self):
        qualifying = self.event(stamp="2026-08-04T19:00:00")
        league = self.event(stamp="2026-10-01T19:00:00")
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(len(updater.tsdb_games([qualifying, league], self.TEAMS, "2026-09-01")), 1)

    NBA_TEAMS = {"los-angeles-lakers": {"name": "Los Angeles Lakers"}, "golden-state-warriors": {"name": "Golden State Warriors"}, "boston-celtics": {"name": "Boston Celtics"}, "los-angeles-clippers": {"name": "Los Angeles Clippers"}}
    NBA_PAGE = ('<table><tr><th>2026 preseason game log</th></tr><tr><td>1</td><td>October 5</td><td>@ Golden State</td><td>W 127–103</td></tr></table>'
                '<table><tr><th>2026–27 game log</th></tr><tr><th>Game</th><th>Date</th><th>Team</th><th>Score</th></tr>'
                '<tr><td>1</td><td>October 20</td><td>@ Golden State</td><td>L 98–124</td></tr>'
                '<tr><td>2</td><td>October 22</td><td>Boston</td><td>W 110–100 (OT)</td></tr>'
                '<tr><td>3</td><td>October 24</td><td>Yad klub</td><td>W 1–0</td></tr>'
                '<tr><td>4</td><td>January 11</td><td>L.A. Clippers</td><td></td></tr></table>')

    def test_nba_game_log(self):
        games = updater.nba_team_games(self.NBA_PAGE, "los-angeles-lakers", self.NBA_TEAMS, 2026)
        self.assertEqual(len(games), 3, "hazırlıq oyunu və tanınmayan rəqib yoxdur")
        first, second, later = games
        self.assertEqual((first["home"], first["away"], first["hs"], first["as"]), ("golden-state-warriors", "los-angeles-lakers", 124, 98), "səfərdə öz hesabı sağdadır")
        self.assertEqual((second["home"], second["hs"], second["as"], second["date"]), ("los-angeles-lakers", 110, 100, "2026-10-22T12:00:00+00:00"))
        self.assertTrue(first["day"])
        self.assertEqual((later["date"][:10], later["away"], later["played"]), ("2027-01-11", "los-angeles-clippers", False))
        self.assertNotIn("hs", later)

    def test_nba_merge_keeps_one_row_per_game(self):
        old = [{"date": "2026-10-20T12:00:00+00:00", "home": "a", "away": "b", "played": False}, {"date": "2026-10-21T12:00:00+00:00", "home": "c", "away": "d", "played": True, "hs": 1, "as": 0}]
        fresh = {"a": [{"date": "2026-10-20T12:00:00+00:00", "home": "a", "away": "b", "played": True, "hs": 2, "as": 1}], "b": [{"date": "2026-10-20T12:00:00+00:00", "home": "a", "away": "b", "played": False}]}
        merged = updater.nba_merge(old, fresh)
        self.assertEqual(len(merged), 2)
        self.assertEqual(merged[0]["hs"], 2, "hesabı olan sətir qalır")

    def test_nba_merge_two_pages_with_different_scores_do_not_flap(self):
        # 2026-12-25: eyni oyun 13 gündə 313 dəfə 113:105 ↔ 113:106 dəyişib, hər dəfə yeni yazılış
        row = lambda **k: dict({"date": "2026-12-01T12:00:00+00:00", "home": "a", "away": "b", "played": True, "hs": 113, "as": 105}, **k)
        guest = row(**{"as": 106})
        games = updater.nba_merge([], {"b": [guest]})
        self.assertEqual(games[0]["as"], 106, "başqa mənbə yoxdursa qonağın səhifəsi də yarayır")
        for fresh in ({"a": [row()]}, {"b": [guest]}, {"b": [guest], "a": [row()]}, {"a": [row()], "b": [guest]}, {"b": [dict(guest, played=False)]}):
            games = updater.nba_merge(games, fresh)
            self.assertEqual([(g["hs"], g["as"], g["played"]) for g in games], [(113, 105, True)], str(list(fresh)))
        self.assertEqual(updater.nba_merge(games, {"a": [row(hs=114)]})[0]["hs"], 114, "ev sahibinin səhifəsindəki düzəliş götürülür")
        self.assertEqual(updater.nba_merge(games, {"a": [], "b": []}), [], "heç bir səhifədə olmayan oyun qalmır")

    def test_new_season_does_not_inherit_last_seasons_games(self):
        with tempfile.TemporaryDirectory() as d, patch.object(updater, "TEAM_DIR", pathlib.Path(d)):
            (pathlib.Path(d) / "braziliya.json").write_text(json.dumps({"id": "braziliya", "key": "2026", "games": [{"played": True}]}), encoding="utf-8")
            self.assertEqual(updater._season_doc({"id": "braziliya", "key": "2026"})["games"], [{"played": True}])
            self.assertEqual(updater._season_doc({"id": "braziliya", "key": "2027"}), {})
            self.assertEqual(updater._season_doc({"id": "yox", "key": "2027"}), {})
        source = (pathlib.Path(updater.__file__)).read_text(encoding="utf-8")
        body = source[source.index("def update_team_pages("):]
        body = body[:body.index("\ndef ", 10)]
        self.assertEqual(body.count("_season_doc(doc)"), 3, "TheSportsDB, NBA və OpenLigaDB: üçü də mövsümə baxır")
        self.assertNotIn("_read_json(TEAM_DIR / f\"{doc['id']}.json\"", body)

    def test_nba_refresh_asks_few_teams_and_waits(self):
        teams = {f"t{i}": {"name": f"Klub {i}"} for i in range(8)}
        doc = {"id": "nba", "key": "2026", "teams": teams}
        stamps, asked = {}, []
        def api(query):
            asked.append(query)
            return {"parse": {"sections": [{"index": "6", "line": "Game log"}]}} if "sections" in query else {"parse": {"text": ""}}
        with patch.object(updater, "_wiki_api", api):
            fresh = updater.nba_refresh(doc, stamps, self.NOW, lambda: False)
            self.assertEqual(len(fresh), updater.NBA_TEAMS_PER_CYCLE)
            self.assertEqual(len(updater.nba_refresh(doc, stamps, self.NOW, lambda: False)), 3, "növbəti dövrə qalanlar")
            self.assertEqual(updater.nba_refresh(doc, stamps, self.NOW, lambda: False), {}, "2 saat dolmayıb")

    def test_merge_replaces_only_asked_rounds(self):
        old = [{"round": "1", "date": "2026-08-01", "home": "a"}, {"round": "2", "date": "2026-08-08", "home": "köhnə"}]
        merged = updater.tsdb_merge(old, {"2": [{"round": "2", "date": "2026-08-09", "home": "təzə"}]})
        self.assertEqual([g["home"] for g in merged], ["a", "təzə"])

    def test_games_fill_the_table_when_wikipedia_lags_but_basketball_keeps_its_own(self):
        rows = [{"team": "a", "pos": 1, "p": 0, "w": 0, "d": 0, "l": 0, "gf": 0, "ga": 0, "gd": 0, "pts": 0, "note": "Avropa"}, {"team": "b", "pos": 2, "p": 0, "w": 0, "d": 0, "l": 0, "gf": 0, "ga": 0, "gd": 0, "pts": 0}]
        doc = {"id": "x", "teams": {"a": {"name": "A"}, "b": {"name": "B"}}, "groups": [{"name": "", "rows": rows}], "sport": "football"}
        games = [{"home": "b", "away": "a", "played": True, "hs": 1, "as": 0, "round": "1", "date": "2026-11-01T10:00:00+00:00"}]
        merged = updater.team_world_with_games(doc, {}, games, updater.TSDB_SOURCE)
        self.assertEqual(merged["source"], updater.TSDB_SOURCE["source"])
        self.assertEqual(merged["groups"][0]["rows"][0]["team"], "b")
        self.assertEqual(merged["groups"][0]["rows"][0]["note"], "Avropa", "zona yerin yanında qalır")
        self.assertEqual(merged["asof"], "2026-11-01")
        basket = updater.team_world_with_games(dict(doc, sport="basketball"), {}, games, updater.TSDB_SOURCE)
        self.assertEqual(basket["groups"][0]["rows"][0]["team"], "a", "basketbol cədvəli xalla hesablanmır")


class SectionPagesTest(unittest.TestCase):
    def test_section_pages_and_sitemap_are_written(self):
        articles = [
            {"id": "1", "title": "Qarabağ <b>qalib</b> gəldi", "category": "idman", "lang": "az", "source": "APA", "sourceUrl": "https://apa.az/1", "publishedAt": "2026-10-27T10:00:00+00:00"},
            {"id": "2", "title": "Galatasaray kazandı", "category": "idman", "lang": "tr", "source": "NTV", "sourceUrl": "https://ntv.com.tr/2", "publishedAt": "2026-10-27T11:00:00+00:00"},
        ]
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            with patch.object(updater, "SECTIONS_DIR", root / "bolme"), patch.object(updater, "SITEMAP_FILE", root / "sitemap.xml"):
                updater.write_sections(articles)
                updater.write_sitemap()
                page = (root / "bolme" / "idman" / "index.html").read_text(encoding="utf-8")
                sitemap = (root / "sitemap.xml").read_text(encoding="utf-8")
                pages = [d for d in (root / "bolme").iterdir() if (d / "index.html").exists()]
        self.assertIn("Qarabağ &lt;b&gt;qalib&lt;/b&gt; gəldi", page)
        self.assertNotIn("Galatasaray", page)  # yalnız Azərbaycan dilində başlıqlar
        self.assertIn('src="../../assets/app.min.js"', page)
        self.assertIn('location.pathname+location.search+"#/bolme/idman"', page)  # köhnə kod üçün; ünvan yolu qalır (2026-11-18)
        self.assertIn('<base href="../../" />', page)
        self.assertIn('<a href="bolme/valyuta/">', page, '<base> kökdür: ../valyuta/ /valyuta/-ya gedib 404 verərdi')
        self.assertNotIn('href="../valyuta/"', page)
        self.assertIn(updater.SITE + "bolme/idman/", sitemap)
        self.assertEqual(len(pages), len(updater.SECTIONS) + len(updater.SECTION_ALIASES) + len(updater.SERVICE_PAGES))  # köhnə ünvanlar yönləndirir
        self.assertIn(updater.SITE + "bolme/valyuta/", sitemap)
        self.assertNotIn("bolme/sehiyye/", sitemap)

    def test_service_pages_carry_real_data_for_search_engines(self):
        articles = [
            {"title": "Bakıda tıxac yarandı", "lang": "az", "source": "APA", "sourceUrl": "https://apa.az/1", "publishedAt": "2026-10-27T10:00:00+00:00"},
            {"title": "Qəzalı vəziyyət elan olundu", "lang": "az", "source": "APA", "sourceUrl": "https://apa.az/2", "publishedAt": "2026-10-27T10:00:00+00:00"},
            {"title": "Trafik sıkışıklığı tıxac", "lang": "tr", "source": "NTV", "sourceUrl": "https://ntv.com.tr/3", "publishedAt": "2026-10-27T10:00:00+00:00"},
        ]
        markets = {"items": [{"label": "Dollar", "value": 1.7, "dec": 4, "unit": "AZN", "src": "AMB", "asOf": "2026-10-31"}, {"label": "Boş", "value": None}]}
        football = {"league": "Misli Premyer Liqası", "season": "2026-2027", "table": [{"pos": 1, "team": "Sabah <b>", "p": 9, "w": 6, "d": 2, "l": 1, "gf": 20, "ga": 4, "pts": 20}]}
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            (root / "m.json").write_text(updater.json.dumps(markets), encoding="utf-8")
            (root / "f.json").write_text(updater.json.dumps(football), encoding="utf-8")
            with patch.object(updater, "SECTIONS_DIR", root / "bolme"), patch.object(updater, "MARKETS_FILE", root / "m.json"), patch.object(updater, "FOOTBALL_FILE", root / "f.json"):
                updater.write_sections(articles)
                read = lambda slug: (root / "bolme" / slug / "index.html").read_text(encoding="utf-8")
                rates, table, road = read("valyuta"), read("cedvel"), read("tixac")
                self.assertIn('"#/bolme/sondeqiqe"', read("sondeqiqe"), "menyudakı /bolme/sondeqiqe/ keçidinin səhifəsi var")
                self.assertIn('"#/bolme/video"', read("video"), "alt zolaqdakı /bolme/video/ keçidinin səhifəsi var")
        self.assertIn("1.7000 AZN", rates)
        self.assertIn("<td>AMB</td>", rates)
        self.assertNotIn("Boş", rates)
        self.assertIn('"#/bolme/valyuta"', rates)
        self.assertIn("Sabah &lt;b&gt;", table)
        self.assertIn("Misli Premyer Liqası", table)
        self.assertIn("apa.az/1", road)
        self.assertNotIn("apa.az/2", road)
        self.assertNotIn("ntv.com.tr", road)

    def test_a_broken_service_file_does_not_stop_the_section_pages(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            (root / "m.json").write_text(updater.json.dumps({"items": [{"label": "Dollar", "value": "pozuq"}]}), encoding="utf-8")
            with patch.object(updater, "SECTIONS_DIR", root / "bolme"), patch.object(updater, "MARKETS_FILE", root / "m.json"), patch.object(updater, "FOOTBALL_FILE", root / "yoxdur.json"):
                updater.write_sections([])
            self.assertTrue((root / "bolme" / "idman" / "index.html").exists())
            self.assertFalse((root / "bolme" / "valyuta" / "index.html").exists())
            self.assertIn("Cədvəl hazırda yoxdur", (root / "bolme" / "cedvel" / "index.html").read_text(encoding="utf-8"))

    def test_social_protection_has_its_own_section(self):
        self.assertEqual(updater.SLUGS["Sosial müdafiə"], "sosial")
        self.assertIn("sosial", [s[0] for s in updater.SECTIONS])
        self.assertEqual(updater.label_for("Pensiya məbləği artırılacaq", "", "az"), "Sosial müdafiə")
        self.assertEqual(updater.label_for("Ünvanlı sosial yardım alanların sayı açıqlanıb", "", "az"), "Sosial müdafiə")
        self.assertEqual(updater.label_for("Şəhid ailələrinə mənzil verilib", "", "az"), "Sosial müdafiə")
        self.assertNotEqual(updater.label_for("Tələbələrə təqaüd verildi, universitetdə imtahan başladı", "", "az"), "Sosial müdafiə")

    def test_every_new_source_is_registered_and_official_pages_have_a_reader(self):
        names = {f[0] for f in updater.FEEDS}
        for name in ("ƏƏSMN", "DSMF", "DOST Agentliyi", "Məşğulluq Agentliyi", "Gəncə ŞİH", "Babək RİH", "Naxçıvan TV"):
            self.assertIn(name, names)
        for url in updater._LIST_SITES:
            self.assertIn(url, updater.PAGE_PARSERS)

    def test_a_list_page_gives_titles_and_the_nearest_date(self):
        card = ('<div><a href="https://x-ih.gov.az/az/news/birinci-xeber-30-10-2026.html"><img src="/a.jpg"></a>'
                '<a href="https://x-ih.gov.az/az/news/birinci-xeber-30-10-2026.html" class="card-title">Kənddə körpünün təmiri aparılır</a><span>29 oktyabr 2026</span></div>'
                '<div><a href="/az/news/ikinci-xeber.html">İkinci xəbər: qəbul keçirilib</a><span>20 oktyabr 2026, 15:05</span></div>'
                '<a href="https://x-ih.gov.az/news.html">Bütün xəbərlər bölməsinə keçid</a>')
        rows = updater.parse_list_page(card, "https://x-ih.gov.az/news.html", r"/az/news/[^/]+\.html$")
        self.assertEqual([r["title"] for r in rows], ["Kənddə körpünün təmiri aparılır", "İkinci xəbər: qəbul keçirilib"])
        self.assertTrue(rows[0]["pubDate"].startswith("2026-10-30"))  # keçiddəki tarix üstündür
        self.assertTrue(rows[1]["pubDate"].startswith("2026-10-20"))
        self.assertEqual(rows[1]["link"], "https://x-ih.gov.az/az/news/ikinci-xeber.html")

    def test_a_date_link_is_not_a_title_and_month_first_dates_are_read(self):
        page = ('<a href="/news/dunya/15-xeber">Yeni xəbərin əsl başlığı burada</a><a href="/news/dunya/15-xeber">16:37 31.10.2026</a>'
                '<span>Oktyabr 30, 2026 11:00</span><a href="/news/dunya/16-xeber">İkinci xəbərin əsl başlığı</a>')
        rows = updater.parse_list_page(page, "https://ntv.az/news", r"/news/[a-z-]+/\d+")
        self.assertEqual(rows[0]["title"], "Yeni xəbərin əsl başlığı burada")
        self.assertTrue(rows[0]["pubDate"].startswith("2026-10-31"))
        self.assertTrue(rows[1]["pubDate"].startswith("2026-10-30"))

    def test_gencexeber_cards_keep_their_own_date_and_a_single_title(self):
        page = ('<div class="post__item" data-date="2026-10-31 15:18:00"><a href="https://gencexeber.az/butun-xeberler/goygol"><img src="/storage/a.webp" alt="x"></a>'
                '<a href="https://gencexeber.az/butun-xeberler"><b>Bütün xəbərlər</b></a><time datetime="2026-10-31T15:18:00+04:00"></time>'
                '<span itemprop="headline">Göygöldə maşın dərəyə aşıb</span><span class="d-none" itemprop="description">Göygöldə maşın dərəyə aşıb</span></div>'
                '<div class="post__item" data-date="2026-10-30 09:05:00"><a href="https://gencexeber.az/butun-xeberler/gence"><img src="/storage/b.webp"></a>'
                '<span itemprop="headline">Gəncədə su borusu təmir edilmir</span></div>')
        rows = updater.PAGE_PARSERS["https://gencexeber.az/butun-xeberler"](page)
        self.assertEqual([r["title"] for r in rows], ["Göygöldə maşın dərəyə aşıb", "Gəncədə su borusu təmir edilmir"])
        self.assertEqual(rows[0]["link"], "https://gencexeber.az/butun-xeberler/goygol")
        self.assertTrue(rows[0]["pubDate"].startswith("2026-10-31T11:18"))
        self.assertTrue(rows[1]["pubDate"].startswith("2026-10-30T05:05"))
        self.assertEqual(rows[1]["image"], "https://gencexeber.az/storage/b.webp")

    def test_yurd_cards_take_the_place_label_but_not_the_section_label(self):
        card = ('<div data-timestamp="2026-10-29 10:00:00"><a href="https://yurd.media/{}" class="news__item "><img src="https://photos.yurd.media/a.jpg" alt="">'
                '<div class="news__region">{}</div><div class="news__date"><svg></svg>{}</div><div class="news__title">\n  {}\n</div></a></div>')
        page = (card.format("hadise/a", "Gəncə", "31.10.2026 18:28", "&quot;QAZ-31&quot; və Mercedes toqquşdu") + card.format("olke/b", "Ölkə", "30.10.2026 09:00", "Assosiasiyanın sədri dəyişdi"))
        rows = updater.PAGE_PARSERS["https://yurd.media/"](page)
        self.assertEqual(rows[0]["title"], '"QAZ-31" və Mercedes toqquşdu')
        self.assertEqual(rows[0]["description"], "Gəncə")
        self.assertTrue(rows[0]["pubDate"].startswith("2026-10-31T14:28"))
        self.assertEqual(rows[1]["description"], "")
        self.assertTrue(rows[1]["pubDate"].startswith("2026-10-30T05:00"))

    def test_avtosfer_list_gives_the_article_link_and_baku_time(self):
        card = ('<article class="news_list">\n<a href="/az/{}"><div class="photo"><img src="/upload/news/small/a.png" alt="x" /></div>'
                '<div class="info"><div class="headline"><span class="style-bold">Kürdəmirdə avtomobil kanala aşıb <span class="style-red">- VİDEO</span> </span> </div>'
                '<div class="datetime">{}</div></div></a></article>')
        page = card.format("hadise/kurdemirde-avtomobil-video-358521", "24 Dekabr 2026 23:15") + card.format("hadise", "24 Dekabr 2026 23:10")
        rows = updater.PAGE_PARSERS["https://avtosfer.az/az/son-xeberler"](page)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["title"], "Kürdəmirdə avtomobil kanala aşıb - VİDEO")
        self.assertEqual(rows[0]["link"], "https://avtosfer.az/az/hadise/kurdemirde-avtomobil-video-358521")
        self.assertEqual(rows[0]["image"], "https://avtosfer.az/upload/news/small/a.png")
        self.assertTrue(rows[0]["pubDate"].startswith("2026-12-24T19:15"))

    def test_sources_added_on_25_december_are_registered(self):
        for name in ["Avtosfer.az", "Medianews.az", "Pravda.az", "Aktual.Media"]:
            self.assertTrue(updater.content_policy.source_registered(name), name)
            self.assertIn(name, [f[0] for f in updater.FEEDS])
        self.assertTrue(updater.content_policy.source_registered("Yeni Sabah"))

    def test_regionplus_cards_join_relative_links_and_images(self):
        page = ('<div class="nn_item_wrapper"><div class="nn_item  l "><div class="article_title">\n<a href="/posts/view/118239" title="x">Глава МИД ожидает необходимых шагов</a>\n</div>'
                '<div class="nn_image"><a href="/posts/view/118239"><img src="cache/images/a.jpg" /></a></div><div class="nn_stats"><span>30.10.2026 17:27</span></div></div></div>')
        rows = updater.PAGE_PARSERS["https://regionplus.az/allnews"](page)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["link"], "https://regionplus.az/posts/view/118239")
        self.assertEqual(rows[0]["image"], "https://regionplus.az/cache/images/a.jpg")
        self.assertTrue(rows[0]["pubDate"].startswith("2026-10-30T13:27"))

    def test_regional_private_sites_are_registered_and_rare_ones_stay_slow(self):
        names = ["Narnews.az", "Cenub.az", "Gəncəxəbər", "Qarabağ Media", "Yurd.Media", "Region Plus", "Gündəlik.az"]
        for name in names:
            self.assertTrue(updater.content_policy.source_registered(name), name)
            self.assertIn(name, [f[0] for f in updater.FEEDS])
        self.assertTrue({"Narnews.az", "Cenub.az", "Region Plus", "Qarabağ Media"} <= updater.SLOW_ONLY_FEEDS)
        self.assertFalse({"Gəncəxəbər", "Yurd.Media", "Gündəlik.az"} & updater.SLOW_ONLY_FEEDS)

    def test_second_list_the_owner_named_is_registered(self):
        for name in ["Oxu24.com", "Baku.ws", "Naxçıvan Xəbərləri", "DW", "Sports.kz"]:
            self.assertTrue(updater.content_policy.source_registered(name), name)
            self.assertIn(name, [f[0] for f in updater.FEEDS])
        self.assertIn("Naxçıvan Xəbərləri", updater.SLOW_ONLY_FEEDS, "ana səhifə 244 KB-dır, dəqiqəlik oxunmur")
        self.assertFalse({"Oxu24.com", "Baku.ws", "DW", "Sports.kz"} & updater.SLOW_ONLY_FEEDS)
        self.assertNotIn("Oxu24.com", [f[0] for f in updater.WORLD_FEEDS])
        policy = updater.content_policy
        for source in ["DW", "Sports.kz"]:
            self.assertIn(source, policy.WORLD_SOURCES)
        self.assertTrue(policy.foreign_about_azerbaijan("DW", "dunya", "Aliyev visits Berlin"), "xarici mənbə Azərbaycandan yaza bilməz")
        self.assertFalse(policy.foreign_about_azerbaijan("DW", "dunya", "Germany's economy grows"))
        self.assertTrue(policy.foreign_about_azerbaijan("Sports.kz", "İdman", "Алиев вручил награду чемпиону"), "rəhbərlik adı keçən idman xəbəri də düşmür")

    def test_naxcivan_cards_read_today_yesterday_and_plain_dates(self):
        card = ('<li>\n    <div class="thumb">\n        <img style="width:105px" src="https://img.naxcivanxeberleri.az/blog/{0}.jpg" class="img-responsive">\n    </div>\n'
                '    <h4>\n        <a href="https://naxcivanxeberleri.az/bloq/{0}">\n            Naxçıvanda yeni məktəb binası açılıb {0}\n            <span style="color: red"></span>\n        </a>\n    </h4>\n'
                '    <div class="meta">\n        <span style="visibility:visible;">{1}</span>\n    </div>\n</li>\n')
        page = '<a href="https://naxcivanxeberleri.az/kateqoriya/siyaset-2">Siyasət</a>' + card.format("a-1", "Bu gün, 17:00") + card.format("b-2", "Dünən,22:00") + card.format("c-3", "30-10-2026")
        rows = updater.PAGE_PARSERS["https://naxcivanxeberleri.az/"](page)
        self.assertEqual(len(rows), 3)
        now = datetime.datetime.now(updater.BAKU)
        self.assertEqual(rows[0]["title"], "Naxçıvanda yeni məktəb binası açılıb a-1")
        self.assertTrue(rows[0]["pubDate"].startswith(updater._list_date(f"{now:%d.%m.%Y} 17:00")[:16]))
        self.assertTrue(rows[1]["pubDate"].startswith(updater._list_date(f"{now - datetime.timedelta(days=1):%d.%m.%Y} 22:00")[:16]))
        self.assertEqual(rows[2]["pubDate"], updater.parse_az_date("30.10.2026"))
        self.assertEqual(rows[0]["image"], "https://img.naxcivanxeberleri.az/blog/a-1.jpg")

    def test_news_sitemap_title_has_no_stray_space(self):
        xml = ('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9"><url><loc>https://oxu24.com/az/dunya/1/a</loc>'
               '<news:news><news:publication_date>2026-11-01T17:00:00+04:00</news:publication_date><news:title>“Figaro”: Fransada xəbər&amp;nbsp;</news:title></news:news></url></urlset>').encode()
        self.assertEqual(updater.parse_feed(xml)[0]["title"], "“Figaro”: Fransada xəbər")

    def test_sites_the_owner_named_are_registered(self):
        for name in ["Nocomment.az", "Mia.az", "Aia.az"]:
            self.assertTrue(updater.content_policy.source_registered(name), name)
            self.assertIn(name, [f[0] for f in updater.FEEDS])
        self.assertIn("Mia.az", updater.SLOW_ONLY_FEEDS, "lenti 800 KB-dır, dəqiqəlik oxunmur")
        self.assertFalse({"Nocomment.az", "Aia.az"} & updater.SLOW_ONLY_FEEDS)

    def test_foreign_unemployment_is_not_our_social_protection(self):
        self.assertNotEqual(updater.categorize("Finlandiya Aİ-də işsizlik səviyyəsinə görə yenidən lider olub", ""), "Sosial müdafiə")
        self.assertEqual(updater.categorize("Bu il əlilliyi olan daha 826 şəxsə reabilitasiya vasitələri verilib", ""), "Sosial müdafiə")
        self.assertEqual(updater.categorize("Pensiyalar artırılacaq", "Azərbaycanda noyabrdan"), "Sosial müdafiə")

    def test_wages_jobs_and_committee_interviews_are_social_protection(self):
        for title in ("ŞAD XƏBƏR - Əməkhaqqılar artırılır", "İşdən çıxan şəxsin son əməkhaqqı nə vaxt ödənilməlidir?", "Ehtiyac meyarı 116 manata çatdırılır",
                      "Gənclər əmək bazarından niyə uzaqlaşır?", "450 mindən çox yeni iş yeri açılacaq", "Musa Quliyev: Heç bir layihə təxirə salınmayıb",
                      "Deputat: Müəllimlərin maaşları artırılmalıdır"):
            self.assertEqual(updater.categorize(title, ""), "Sosial müdafiə", title)

    def test_a_passing_summary_phrase_does_not_make_social_protection(self):
        self.assertNotEqual(updater.categorize("Müşfiq Borçalının 55 illik yubileyi keçirildi", "Tədbirdə sosial dəstək qeyd olundu"), "Sosial müdafiə")
        self.assertNotEqual(updater.categorize("Dünyada işsizlərin sayı artır", ""), "Sosial müdafiə")

    def test_foreign_and_sport_pay_stays_out_of_social_protection(self):
        self.assertNotEqual(updater.categorize("Futbolçuların maaşları açıqlandı: Qarabağ matçı öncəsi", ""), "Sosial müdafiə")
        self.assertNotEqual(updater.categorize("В России выросли зарплаты", "Москва"), "Sosial müdafiə")
        self.assertNotEqual(updater.categorize("Pensions rise", "", "en", None, True), "Sosial müdafiə")
        self.assertNotEqual(updater.categorize("Зарплаты растут", "", "ru", None, True), "Sosial müdafiə")

    def test_yuan_is_a_tracked_currency(self):
        self.assertIn(("CNY", "Yuan", "AZN", 4), updater.MARKET_DEFS)

    def test_lent_links_lead_to_the_story_not_the_home_page(self):
        fix = updater.fix_source_link
        self.assertEqual(fix("https://lent.az/xeber/idman/baslig-40694450/1"), "https://lent.az/xeber/idman/baslig-40694450")
        self.assertEqual(fix("https://lent.az/xeber/idman/baslig-40694450"), "https://lent.az/xeber/idman/baslig-40694450")
        self.assertEqual(fix("https://apa.az/xeber/baslig-40694450/1"), "https://apa.az/xeber/baslig-40694450/1")

    def test_doubled_image_address_is_repaired(self):
        self.assertEqual(updater._abs_img("https://azpolitika.infohttps://static.azpolitika.info/a.jpg", "https://azpolitika.info/x"), "https://static.azpolitika.info/a.jpg")
        kept = "https://iaaspr.tmgrup.com.tr/5cd/0/0?u=https://iaspr.tmgrup.com.tr/a.jpg"
        self.assertEqual(updater._abs_img(kept, "https://x.tr/"), kept)

    def test_page_image_prefers_full_address_and_skips_site_logo(self):
        sporx = b'<meta property="og:image" content="/img/59/a.jpg"><script>{"image":"https://cdn.sporx.com/img/59/a.jpg"}</script>'
        self.assertEqual(updater._og_from_html(sporx, "https://www.sporx.com/x"), "https://cdn.sporx.com/img/59/a.jpg")
        url = "https://lent.az/xeber/hadise/gizli-toy-1/1"
        lent = ('<meta property="og:image" content="https://lent.az/site/assets/images/img/lent-az.png">'
                '<a href="https://lent.az/xeber/hadise/basqa-xeber/1"><img src="https://lent.az/storage/news/big/basqa.webp"></a>'
                '<img src="https://lent.az/storage/news/october/31/middle/onde.webp"><h1 class="news-title">Önə çıxan başqa xəbər</h1>'
                '<a target="_blank" href="' + url + '" aria-label="x"><img src="https://lent.az/storage/news/big/oz.webp" alt="x"></a>').encode()
        self.assertEqual(updater._og_from_html(lent, url), "https://lent.az/storage/news/big/oz.webp")
        by_number = '<a href="https://lent.az/xeber/idman/basqa-baslig-40694450"><img src="https://lent.az/storage/news/big/n.webp"></a>'.encode()
        self.assertEqual(updater._og_from_html(by_number, "https://lent.az/xeber/idman/ilk-baslig-40694450/1"), "https://lent.az/storage/news/big/n.webp")
        no_card = lent.replace(url.encode(), b"https://lent.az/xeber/hadise/ucuncu/1")
        self.assertEqual(updater._og_from_html(no_card, url), "", "öz kartı yoxdursa yanlış şəkil yox, şəkilsiz")
        same = b'<meta property="og:image" content="https://x.az/brand.png"><a href="/xeber/uzun-unvan-1"><img src="https://x.az/news/a.jpg"></a>'
        self.assertEqual(updater._og_from_html(same, "https://x.az/xeber/uzun-unvan-1", {"https://x.az/brand.png"}), "https://x.az/news/a.jpg")
        self.assertTrue(updater._is_generic_img("https://lent.az/storage/news/2026/october/31/middle/a.webp"), "səhv götürülmüş önə çıxan şəkil təmizlənir")

    def test_page_lookup_tells_blocked_from_network_failure(self):
        blocked = updater.urllib.error.HTTPError("u", 403, "x", {}, None)
        with patch.object(updater.urllib.request, "urlopen", side_effect=blocked):
            self.assertEqual(updater._fetch_og("https://report.az/1"), "")
        with patch.object(updater.urllib.request, "urlopen", side_effect=TimeoutError()):
            self.assertIsNone(updater._fetch_og("https://report.az/1"))

    def test_the_slow_pass_does_not_wipe_what_the_fresh_image_pass_wrote_meanwhile(self):
        """Kod auditi 2026-11-29: yavaş dövrə og.json-u əvvəldə oxuyur, 120-dək səhifə soruşur, sonra bütöv yazırdı. Arada təzə şəkil
        prosesinin (--og, 30 saniyədən bir) yazdığı şəkil və «yenidən soruşma» vaxtı silinirdi."""
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, "OUT_DIR", pathlib.Path(tmp)), patch.object(updater, "OG_FILE", pathlib.Path(tmp) / "og.json"), \
                patch.object(updater, "IMG_CHECK_FILE", pathlib.Path(tmp) / "img.json"):
            og = pathlib.Path(tmp) / "og.json"
            og.write_text(json.dumps({"https://x.az/kohne": "https://x.az/k.jpg", "https://x.az/bos": "", "_meta": {"retryAfter": {}}}), encoding="utf-8")
            def page(url, skip=()):
                # səhifə soruşularkən --og prosesi faylı yazır: yeni xəbərin şəkli, əvvəl boş olanın şəkli, bir «yenidən soruş» vaxtı
                doc = json.loads(og.read_text(encoding="utf-8"))
                doc.update({"https://x.az/teze": "https://x.az/t.jpg", "https://x.az/bos": "https://x.az/b.jpg", "https://x.az/gozle": ""})
                doc["_meta"] = {"retryAfter": {"https://x.az/gozle": 9999999999}}
                og.write_text(json.dumps(doc), encoding="utf-8")
                return "https://x.az/y.jpg"
            rows = [{"sourceUrl": "https://x.az/yavas"}, {"sourceUrl": "https://x.az/kohne"}, {"sourceUrl": "https://x.az/bos", "imageUrl": "https://x.az/lent.jpg"}]
            with patch.object(updater, "_fetch_og", side_effect=page):
                updater.fill_og_images(rows)
            doc = json.loads(og.read_text(encoding="utf-8"))
        self.assertEqual(doc["https://x.az/yavas"], "https://x.az/y.jpg", "yavaş dövrənin öz tapdığı")
        self.assertEqual(doc["https://x.az/teze"], "https://x.az/t.jpg", "arada yazılan yeni şəkil qalır")
        self.assertEqual(doc["https://x.az/bos"], "https://x.az/b.jpg", "arada tapılan şəkil boş cavabın üstünə yazılır")
        self.assertEqual(doc["https://x.az/kohne"], "https://x.az/k.jpg")
        self.assertEqual(doc["_meta"]["retryAfter"].get("https://x.az/gozle"), 9999999999, "«yenidən soruşma» vaxtı itmir")

    def test_found_image_survives_while_the_story_is_out_of_the_list(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, "OUT_DIR", pathlib.Path(tmp)), patch.object(updater, "OG_FILE", pathlib.Path(tmp) / "og.json"), patch.object(updater, "IMG_CHECK_FILE", pathlib.Path(tmp) / "c.json"):
            with patch.object(updater, "_fetch_og", return_value="https://x.az/a.jpg") as fetch:
                updater.fill_og_images([{"sourceUrl": "https://x.az/1"}])
                updater.fill_og_images([{"sourceUrl": "https://x.az/2", "imageUrl": "https://x.az/b.jpg"}])
                back = [{"sourceUrl": "https://x.az/1"}]
                updater.apply_og_cache(back)
                self.assertEqual(back[0]["imageUrl"], "https://x.az/a.jpg", "lentə qayıdan xəbər şəklini sürətli dövrədə alır")
                updater.fill_og_images([{"sourceUrl": "https://x.az/1"}])
                self.assertEqual(fetch.call_count, 1, "səhifə yenidən sorğulanmır")

    def test_page_lookup_answer_for_a_blocked_page_is_not_retried_after_returning(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, "OUT_DIR", pathlib.Path(tmp)), patch.object(updater, "OG_FILE", pathlib.Path(tmp) / "og.json"):
            with patch.object(updater, "_fetch_og", return_value="") as fetch:
                updater.fill_og_images([{"sourceUrl": "https://x.az/1"}])
                updater.fill_og_images([{"sourceUrl": "https://x.az/2", "imageUrl": "https://x.az/b.jpg"}])
                updater.fill_og_images([{"sourceUrl": "https://x.az/1"}])
                self.assertEqual(fetch.call_count, 1, "403 verən sayta 6 saat ərzində təkrar sorğu yoxdur")

    def test_image_cache_outside_the_list_has_a_limit(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, "OUT_DIR", pathlib.Path(tmp)), patch.object(updater, "OG_FILE", pathlib.Path(tmp) / "og.json"), patch.object(updater, "OG_KEEP_OUTSIDE", 2):
            with patch.object(updater, "_fetch_og", return_value=""):
                for n in range(5):
                    updater.fill_og_images([{"sourceUrl": f"https://x.az/{n}"}])
            stored = json.loads((pathlib.Path(tmp) / "og.json").read_text(encoding="utf-8"))
            self.assertEqual(sorted(k for k in stored if k != "_meta"), ["https://x.az/2", "https://x.az/3", "https://x.az/4"])

    def test_dead_image_is_remembered_after_the_story_lost_it(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, "CACHE_DIR", pathlib.Path(tmp)), patch.object(updater, "IMG_CHECK_FILE", pathlib.Path(tmp) / "c.json"), patch.object(updater, "OG_FILE", pathlib.Path(tmp) / "og.json"):
            dead, live = "https://files.modern.az/dead.jpg", "https://apa.az/ok.jpg"
            with patch.object(updater, "_image_dead", side_effect=lambda u: u == dead) as probe:
                updater.drop_dead_images([{"sourceUrl": "https://modern.az/1", "imageUrl": dead}, {"sourceUrl": "https://apa.az/1", "imageUrl": live}])
                updater.drop_dead_images([{"sourceUrl": "https://modern.az/1", "imageUrl": None}])
                self.assertEqual(probe.call_count, 2)
            stored = json.loads((pathlib.Path(tmp) / "c.json").read_text(encoding="utf-8"))
            self.assertEqual(stored, {dead: True}, "ölü ünvan qalır, sağlamı lentdən çıxanda silinir")
            back = [{"sourceUrl": "https://modern.az/1", "imageUrl": dead}]
            updater.apply_og_cache(back)
            self.assertIsNone(back[0]["imageUrl"], "lentə qayıdan xəbərdə ölü şəkil göstərilmir")

    def test_dead_feed_image_is_dropped_and_the_page_image_used(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, "CACHE_DIR", pathlib.Path(tmp)), patch.object(updater, "IMG_CHECK_FILE", pathlib.Path(tmp) / "c.json"), patch.object(updater, "OG_FILE", pathlib.Path(tmp) / "og.json"):
            rows = [{"sourceUrl": "https://modern.az/1", "imageUrl": "https://files.modern.az/dead.jpg"}, {"sourceUrl": "https://apa.az/1", "imageUrl": "https://apa.az/ok.jpg"}]
            with patch.object(updater, "_image_dead", side_effect=lambda u: "dead" in u) as probe:
                updater.drop_dead_images(rows)
                self.assertEqual(probe.call_count, 2)
                updater.drop_dead_images([{"imageUrl": "https://apa.az/ok.jpg"}])
                self.assertEqual(probe.call_count, 2, "yoxlanan ünvan təkrar sorğulanmır")
            self.assertIsNone(rows[0]["imageUrl"])
            self.assertEqual(rows[1]["imageUrl"], "https://apa.az/ok.jpg")
            (pathlib.Path(tmp) / "c.json").write_text('{"https://files.modern.az/dead.jpg": true}', encoding="utf-8")
            (pathlib.Path(tmp) / "og.json").write_text('{"https://modern.az/1": "https://files.modern.az/photo/a.png"}', encoding="utf-8")
            fast = [{"sourceUrl": "https://modern.az/1", "imageUrl": "https://files.modern.az/dead.jpg"}]
            updater.apply_og_cache(fast)
            self.assertEqual(fast[0]["imageUrl"], "https://files.modern.az/photo/a.png")

    def test_telegram_post_photo_becomes_the_image(self):
        page = ('<div class="tgme_widget_message_wrap"><a class="tgme_widget_message_photo_wrap 1 x" href="https://t.me/r/1" style="width:1px;background-image:url(\'https://cdn4.telesco.pe/file/a.jpg\')"></a>'
                '<div class="tgme_widget_message_text">Bu xəbərin başlığı kifayət qədər uzundur <a href="https://report.az/a/b">x</a></div><time datetime="2026-10-31T10:00:00+00:00"></time></div>')
        with patch.object(updater, "fetch", return_value=page.encode()):
            rows = updater.telegram_items("r", "report.az", pages=1)
        self.assertEqual(rows[0]["image"], "https://cdn4.telesco.pe/file/a.jpg")

    def test_state_sites_never_hold_the_fast_cycle(self):
        self.assertIn("Gəncə ŞİH", updater.SLOW_ONLY_FEEDS)
        self.assertIn("ƏƏSMN", updater.SLOW_ONLY_FEEDS)
        self.assertNotIn("APA", updater.SLOW_ONLY_FEEDS)
        with patch.object(updater, "fetch_feed", side_effect=AssertionError("şəbəkəyə çıxmamalıdır")), patch.object(updater, "_fetch_conditional", side_effect=AssertionError("şəbəkəyə çıxmamalıdır")):
            feed = ("Gəncə ŞİH", "https://ganja-ih.gov.az/news.html", "az", "Bölgələr")
            self.assertEqual(updater.fetch_feed_fast(feed)["items"], [])
            kept = updater.fetch_feed_fast(feed, {"items": [{"title": "x"}], "at": 5, "err": "köhnə"})
            self.assertEqual(kept["items"], [{"title": "x"}])
            self.assertIsNone(kept["err"])

    def test_read_more_buttons_take_the_title_above_them(self):
        page = '<h1 class="t">Sakinlərlə səyyar qəbul keçirilib</h1><span>07.10.2026</span><a href="https://b-ih.gov.az/xeber/seyyar-qebul" class="cta">Ətraflı</a>'
        rows = updater.parse_list_page(page, "https://b-ih.gov.az/xeberler", r"/xeber/[^/?#]+$")
        self.assertEqual(rows[0]["title"], "Sakinlərlə səyyar qəbul keçirilib")
        self.assertTrue(rows[0]["pubDate"].startswith("2026-10-07"))

    def test_site_url_follows_the_cname_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            self.assertEqual(updater.site_url(root), "https://8ulduz.github.io/8ulduz/")
            (root / "CNAME").write_text("8ulduz.az\n", encoding="utf-8")
            self.assertEqual(updater.site_url(root), "https://8ulduz.az/")

    def test_background_reference_is_not_chronicle(self):
        for title in ("2027-ci il nə ilidir?", "Keçmiş köçkünlər Laçında qəbul edildi"):
            with self.subTest(title=title):
                self.assertNotEqual(updater.label_for(title, "Prezident İlham Əliyev sərəncam imzalayıb.", "az"), "Prezident")

    def test_actual_chronicle_in_multiple_languages(self):
        for title, lang in (("İlham Əliyev qonağı qəbul edib", "az"),
                            ("Prezident İlham Əliyevin sosial şəbəkə hesablarında paylaşım", "az"),
                            ("Mehriban Əliyeva rəssamı təbrik edib", "az"),
                            ("Ильхам Алиев принял делегацию", "ru"),
                            ("President Ilham Aliyev meets delegation", "en")):
            with self.subTest(title=title):
                self.assertEqual(updater.label_for(title, "", lang), "Prezident")

    def test_someone_elses_president_is_not_chronicle(self):
        for title, summary in (("Qurban Qurbanovu “Fənərbağça”nın prezidentinə məsləhət görən", ""),
                               ("Azercell prezidentindən açıqlama", ""),
                               ("Baş prokuror Konstitusiya Məhkəməsinə hücum edən prezidentlə bağlı tədbirlər görməyə çağırdı", ""),
                               ("Husilər prezident sarayına zərbələr endirdi", ""),
                               ("Prezident sarayına zərbələr endirildi", "Yəməndə döyüşlər davam edir"),
                               ("Prezident seçkidən sonra danışdı", "Moldovada səslər sayılıb"),
                               ("Vaşinqtonda hansı partiyanın namizədi prezident ola biləcək? - Baku TV CANLI", ""),
                               ("Ağ Evdə prezident çıxış etdi", ""),
                               ("Kim prezident olacaq?", "")):
            with self.subTest(title=title):
                self.assertNotEqual(updater.label_for(title, summary, "az"), "Prezident")

    def test_our_president_without_a_name_stays_in_chronicle(self):
        """Sahib, 2026-11-29 («Zuğulbaya yad xəbər düşməsin!»): başlıqda ad yoxdursa sübut lazımdır — xülasədə ad və ya yavaş dövrənin
        qərarı (proof). Əvvəl bu başlıqlar boş xülasə ilə də Zuğulbaya düşürdü; eyni yolla «Nazir bu xəbəri prezidentə ağlayaraq
        çatdırdı» (Türkiyə) də düşmüşdü. Sübutsuz başlıq öz adi bölməsində qalır, sübut tapılanda keçir."""
        unnamed = ("Prezident: Beynəlxalq təmaslarımız göstərir ki, Azərbaycan etibar qazanan tərəfdir",
                   "Prezidentin tapşırığı icra edilir",
                   "Prezidentdən dünyaya qəti və birmənalı mesaj",
                   "Prezident Mürvət Həsənlini medalla təltif etdi",
                   "Prezidentin sosial şəbəkə hesablarında paylaşım")
        for title in unnamed:
            with self.subTest(title=title):
                self.assertNotEqual(updater.label_for(title, "", "az"), "Prezident", "sübut yoxdur")
                self.assertNotEqual(updater.label_for(title, title, "az"), "Prezident", "xülasə başlığın təkrarıdır")
                self.assertEqual(updater.label_for(title, "", "az", proof=True), "Prezident", "yavaş dövrə sübut tapıb")
                self.assertEqual(updater.label_for(title, "Bununla bağlı Prezident İlham Əliyev sərəncam imzalayıb.", "az"), "Prezident", "xülasədə ad")
        for title, summary in (("Azərbaycan lideri Çex Respublikasının Prezidentini təbrik edib", ""),
                               ("Prezident tədbir iştirakçılarına müraciət ünvaladı", "İlham Əliyev Fransa nümayəndələrini salamlayıb")):
            with self.subTest(title=title):
                self.assertEqual(updater.label_for(title, summary, "az"), "Prezident")

    def test_official_site_keeps_its_section_with_any_title(self):
        self.assertEqual(updater.label_for("Sənədlər imzalanıb", "", "az", "Prezident"), "Prezident")

    def test_sport_site_language_reaches_the_sport_section(self):
        for title in ("Qurban Qurbanovu “Fənərbağça”nın prezidentinə məsləhət görən",
                      "Rüfət meydana çıxdı, komandası son anda 1 xalı qurtardı",
                      "\"Erzurumspor\" uduzdu, Nəriman Axundzadə yenə ehtiyatda qaldı",
                      "“Bizim onlardan geri qalmağımızın əsas səbəbi heyətimizdə legionerlərin olmamasıdır”",
                      "\"Sabah\" və \"Qarabağ\" Azərbaycanın ən yüksək səviyyəli komandalarıdır\""):
            with self.subTest(title=title):
                self.assertEqual(updater.label_for(title, "", "az", "İdman?"), "İdman")

    def test_sport_site_keeps_its_other_stories_out_of_sport(self):
        self.assertEqual(updater.label_for("Prezident İlham Əliyev İspaniya millisini mükafatlandırdı", "", "az", "İdman?"), "Prezident")
        self.assertNotEqual(updater.label_for("Məşhur cütlük 29 il əvvəl sevgilərinin başladığı yerə getdi - FOTOLAR", "", "az", "İdman?"), "İdman")
        self.assertNotEqual(updater.label_for("Bakıda gecə klubu bağlandı", "", "az"), "İdman")  # başqa saytda bu söz idman deyil

    def test_first_screen_holds_what_the_top_of_the_home_page_needs(self):
        now = datetime.datetime(2026, 11, 1, 12, 0, tzinfo=datetime.timezone.utc)
        at = lambda hours: (now - datetime.timedelta(hours=hours)).isoformat()
        row = lambda i, hours, **more: dict({"id": str(i), "title": f"Xəbər nömrə {i} başlığı", "category": "gundem", "lang": "az", "publishedAt": at(hours)}, **more)
        rows = [row(i, 10 + i / 100) for i in range(200)]
        rows.append(row("cox", 17, alts=[{"sourceUrl": str(i)} for i in range(9)]))  # çox mənbə: slayderə düşür
        rows.append(row("eyni", 17.5, title="Xəbər nömrə cox başlığı"))  # eyni başlıq: sayt onu birləşdirir, qalmalıdır
        rows.append(row("yeni", 0))
        rows.append(row("prez", 500, category="prezident", title="İlham Əliyev qəbul edib"))
        rows.append(row("ru", 0, lang="ru"))
        ids = {a["id"] for a in updater.first_screen_rows(rows, now)}
        self.assertTrue({"cox", "eyni", "yeni", "prez"} <= ids)
        self.assertNotIn("ru", ids)  # başqa dil tam lenti gözləyir
        self.assertLess(len(ids), 100)

    def test_first_screen_keeps_a_twin_marked_as_another_language(self):
        now = datetime.datetime(2026, 11, 1, 12, 0, tzinfo=datetime.timezone.utc)
        row = {"title": "Bakıda yeni park açıldı bu gün", "category": "gundem", "publishedAt": now.isoformat()}
        ids = {a["id"] for a in updater.first_screen_rows([dict(row, id="az", lang="az"), dict(row, id="tr", lang="tr")], now)}
        self.assertEqual(ids, {"az", "tr"})

    def test_first_screen_keeps_recent_stories_only_when_enough_exist(self):
        now = datetime.datetime(2026, 11, 1, 12, 0, tzinfo=datetime.timezone.utc)
        old = {"id": "k", "title": "Köhnə amma çox yazılan xəbər", "category": "gundem", "lang": "az", "publishedAt": (now - datetime.timedelta(days=9)).isoformat(), "alts": [{"sourceUrl": "x"}] * 5}
        fresh = [{"id": str(i), "title": f"Təzə xəbər nömrə {i}", "category": "gundem", "lang": "az", "publishedAt": (now - datetime.timedelta(hours=1, minutes=i)).isoformat()} for i in range(60)]
        self.assertNotIn("k", {a["id"] for a in updater.first_screen_rows([old] + fresh, now)})
        self.assertIn("k", {a["id"] for a in updater.first_screen_rows([old] + fresh[:3], now)})

    def test_dead_story_moves_to_its_other_source(self):
        row = {"id": "x", "source": "Modern.az", "sourceUrl": "https://modern.az/1", "title": "Başlıq", "publishedAt": "2026-11-01T10:00:00+00:00", "lang": "az", "imageUrl": "https://modern.az/1.jpg",
               "alts": [{"source": "APA", "sourceUrl": "https://apa.az/1", "title": "APA başlığı", "publishedAt": "2026-11-01T10:05:00+00:00", "lang": "az"}, {"source": "Oxu.az", "sourceUrl": "https://oxu.az/1"}]}
        moved = updater.drop_dead_links([row], {"https://modern.az/1"})[0]
        self.assertEqual((moved["source"], moved["sourceUrl"], moved["title"]), ("APA", "https://apa.az/1", "APA başlığı"))
        self.assertEqual(moved["imageUrl"], "https://modern.az/1.jpg")
        self.assertEqual([a["source"] for a in moved["alts"]], ["Oxu.az"])
        self.assertNotEqual(moved["id"], "x")
        self.assertEqual(updater.drop_dead_links([row], {"https://modern.az/1", "https://apa.az/1", "https://oxu.az/1"}), [])
        self.assertEqual(updater.drop_dead_links([row], {"https://oxu.az/1"})[0]["alts"][0]["source"], "APA")

    def test_only_the_site_itself_can_call_a_link_dead(self):
        def answer(code):
            def opener(req, timeout=None):
                raise urllib.error.HTTPError(req.full_url, code, "x", {}, None)
            return opener
        for code, want in ((404, "dead"), (410, "dead"), (403, "unknown"), (429, "unknown"), (500, "unknown"), (503, "unknown")):
            with self.subTest(code=code), patch.object(updater.urllib.request, "urlopen", answer(code)):
                self.assertEqual(updater.link_status("https://a.az/xeber/1"), want)
        with patch.object(updater.urllib.request, "urlopen", side_effect=TimeoutError()):
            self.assertEqual(updater.link_status("https://a.az/xeber/1"), "unknown")

    def test_a_redirect_to_the_home_page_is_a_dead_link(self):
        class Landed:
            def __init__(self, url): self.url = url
            def __enter__(self): return self
            def __exit__(self, *a): return False
            def geturl(self): return self.url
        with patch.object(updater.urllib.request, "urlopen", lambda req, timeout=None: Landed("https://a.az/")):
            self.assertEqual(updater.link_status("https://a.az/xeber/1"), "dead")
        with patch.object(updater.urllib.request, "urlopen", lambda req, timeout=None: Landed("https://a.az/yeni/1")):
            self.assertEqual(updater.link_status("https://a.az/xeber/1"), "alive")

    def test_link_check_finds_dead_keeps_unknown_and_spares_a_broken_site(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            urls = ["https://a.az/1", "https://b.az/1", "https://c.az/1"] + [f"https://nasaz.az/{i}" for i in range(5)]
            (root / "news.json").write_text(json.dumps({"articles": [{"sourceUrl": u, "publishedAt": "2026-11-01T10:00:00+00:00"} for u in urls]}), encoding="utf-8")
            health = root / "link_health.json"
            answers = {"https://a.az/1": "dead", "https://b.az/1": "alive", "https://c.az/1": "unknown"}
            with patch.object(updater, "OUT_FILE", root / "news.json"), patch.object(updater, "LINK_HEALTH_FILE", health), patch.object(updater, "CACHE_DIR", root), \
                    patch.object(updater, "link_status", lambda u: answers.get(u, "dead")), contextlib.redirect_stdout(io.StringIO()):
                updater.check_links(now=1000000.0)
                state = json.loads(health.read_text(encoding="utf-8"))
                self.assertTrue(state["https://a.az/1"]["dead"])
                self.assertNotIn("dead", state["https://b.az/1"])
                self.assertNotIn("dead", state["https://c.az/1"])
                self.assertFalse(any(v.get("dead") for u, v in state.items() if "nasaz" in u))  # sayt özü nasazdır
                answers["https://a.az/1"] = "alive"
                updater.check_links(now=1000000.0 + 30)  # hələ vaxtı çatmayıb
                self.assertTrue(json.loads(health.read_text(encoding="utf-8"))["https://a.az/1"]["dead"])
                updater.check_links(now=1000000.0 + updater.LINK_DEAD_RECHECK_S + 1)
                self.assertNotIn("dead", json.loads(health.read_text(encoding="utf-8"))["https://a.az/1"])

    def test_absheron_is_not_usa(self):
        self.assertEqual(updater.label_for("Abşeronda oğula hökm oxundu", "məhkəmə qərarı", "az"), "Cəmiyyət")
        self.assertTrue(updater.has_any(updater.norm_az("ABŞ-da görüş keçirildi"), ["abş"]))
        self.assertTrue(updater.has_any(updater.norm_az("ABŞ"), ["abş"]))
        self.assertFalse(updater.has_any(updater.norm_az("Abşeron"), ["abş"]))

    def test_real_crime_headlines_are_society(self):
        self.assertEqual(updater.label_for("Abşeronda anasının üstünə benzin töküb yandıran oğula hökm oxundu",
                                          "Abdurrəhman Həsənlinin məhkəmə prosesi başa çatıb.", "az"), "Cəmiyyət")
        self.assertEqual(updater.label_for("Еще одна массовая драка в Баку",
                                          "Инцидент случился перед банкетным залом.", "ru"), "Cəmiyyət")
        self.assertNotEqual(updater.label_for("Mehribanlıq nədir?", "", "az"), "Prezident")


class UndatedFeedTest(unittest.TestCase):
    NOW = datetime.datetime(2026, 10, 28, 9, 0, tzinfo=datetime.timezone.utc)

    def test_page_date_is_read_from_json_ld_meta_or_time(self):
        now = self.NOW
        self.assertEqual(updater.parse_page_date(b'<script type="application/ld+json">{"datePublished": "2026-10-28 11:32"}</script>', now),
                         "2026-10-28T07:32:00+00:00")  # zonasız: Bakı vaxtı
        self.assertEqual(updater.parse_page_date('<meta content="2026-10-27T13:50:00+04:00" property="article:published_time">', now),
                         "2026-10-27T09:50:00+00:00")
        self.assertEqual(updater.parse_page_date('<time datetime="2026-10-26T08:00:00Z">dünən</time>', now), "2026-10-26T08:00:00+00:00")
        self.assertEqual(updater.parse_page_date('<meta property="article:published_time" content="2030-01-01T00:00:00Z">', now), "")  # gələcək
        self.assertEqual(updater.parse_page_date("<html><body>tarix yoxdur</body></html>", now), "")

    def test_url_date_hint(self):
        self.assertEqual(updater.url_date_hint("https://ikisahil.az/post/x", "https://ikisahil.az/photo/600x0_2/upload/2026/10/28/a.jpg"),
                         datetime.date(2026, 10, 28))
        self.assertEqual(updater.url_date_hint("https://x.az/news/2026-09-16/abc"), datetime.date(2026, 9, 16))
        self.assertIsNone(updater.url_date_hint("https://x.az/news/123456", ""))

    def test_undated_items_use_page_date_once_and_old_ones_are_dropped(self):
        now, cache = self.NOW, {}
        fresh = {"link": "https://ikisahil.az/post/a", "image": "https://ikisahil.az/photo/upload/2026/10/28/x.jpg"}
        old = {"link": "https://ikisahil.az/post/b", "image": "https://ikisahil.az/photo/upload/2026/09/16/y.jpg"}
        with patch.object(updater, "_fetch_page_date", return_value="2026-10-28T07:32:00+00:00") as fetched:
            iso, budget = updater.undated_date(fresh, cache, 30, now=now)
            self.assertEqual((iso, budget), ("2026-10-28T07:32:00+00:00", 29))
            self.assertEqual(updater.undated_date(fresh, cache, budget, now=now), (iso, 29))  # keşdən, sorğusuz
            self.assertEqual(updater.undated_date(old, cache, budget, now=now), ("", 29))  # köhnə yazı: sorğusuz atılır
            self.assertEqual(fetched.call_count, 1)
        with patch.object(updater, "_fetch_page_date", return_value=""):
            self.assertEqual(updater.undated_date({"link": "https://x.az/n"}, cache, 0, now=now), ("", 0))  # büdcə bitib
            self.assertEqual(updater.undated_date({"link": "https://x.az/n"}, cache, 1, now=now), ("2026-10-28T09:00:00+00:00", 0))  # ilk görülmə
            self.assertEqual(updater.undated_date({"link": "https://x.az/d", "image": "https://x.az/i/2026/10/27/p.jpg"}, cache, 1, now=now),
                             ("2026-10-27T08:00:00+00:00", 0))  # ünvan tarixi, Bakı 12:00
        self.assertEqual(set(cache), {"https://ikisahil.az/post/a", "https://x.az/n", "https://x.az/d"})

    def test_date_cache_is_pruned_and_saved(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            with patch.object(updater, "OUT_DIR", root), patch.object(updater, "DATES_FILE", root / "dates.json"):
                updater.save_dates({"https://a": "2026-10-28T07:00:00+00:00", "https://b": "2026-10-01T07:00:00+00:00", "bad": None}, now=self.NOW)
                self.assertEqual(updater.load_dates(), {"https://a": "2026-10-28T07:00:00+00:00"})


class UpdateHealthTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(dir=pathlib.Path(__file__).parent)
        self.root = pathlib.Path(self.tmp.name)
        self.patches = []
        for name, value in {"OUT_DIR": self.root, "OUT_FILE": self.root / "news.json",
                            "STATUS_FILE": self.root / "status.json", "SOURCES_FILE": self.root / "sources.json",
                            "DATES_FILE": self.root / "dates.json", "LATEST_FILE": self.root / "latest.json", "LINK_HEALTH_FILE": self.root / "link_health.json", "FIRST_FILE": self.root / "first.json",
                            "RECENT_FILE": self.root / "recent.json", "CACHE_DIR": self.root,
                            "NEWS_SITEMAP_FILE": self.root / "sitemap-news.xml",  # main() onu da yazır: repodakı əsl fayl boşalmasın
                            "FEEDS": [("Test", "https://example.com/rss", "az", None)]}.items():
            p = patch.object(updater, name, value)
            p.start()
            self.patches.append(p)
        # Bu testlər tarix və status məntiqi üçündür; məzmun qaydası test_red_lines.py-dadır.
        p = patch.object(updater.content_policy, "enforce", lambda articles: (articles, {}))
        p.start()
        self.patches.append(p)
        self.article = {"id": "old", "sourceUrl": "https://example.com/old", "source": "Test",
                        "title": "Məktəb açıldı", "summary": "", "lang": "az", "category": "cemiyyet",
                        "publishedAt": datetime.datetime.now(datetime.timezone.utc).isoformat()}
        updater.OUT_FILE.write_text(json.dumps({"articles": [self.article]}), encoding="utf-8")

    def tearDown(self):
        for p in reversed(self.patches):
            p.stop()
        self.tmp.cleanup()

    def cycle(self, feed_result):
        with patch.object(updater, "fetch_feed", return_value=feed_result), \
             patch.object(updater, "official_items", return_value=([], [])), \
             patch.object(updater, "official_source_rows", return_value=[]), \
             patch.object(updater, "fill_og_images", return_value=0), \
             contextlib.redirect_stdout(io.StringIO()):
            return updater.main()

    def test_all_sources_fail_preserves_news_and_success_time(self):
        before = updater.OUT_FILE.read_bytes()
        updater.STATUS_FILE.write_text('{"checkedAt":"2026-10-01T00:00:00+00:00","ok":true}')
        result = self.cycle(("Test", [], "timeout", "https://example.com/rss"))
        self.assertFalse(result["ok"])
        self.assertEqual(updater.OUT_FILE.read_bytes(), before)
        updater.write_status(**result)
        status = json.loads(updater.STATUS_FILE.read_text())
        self.assertFalse(status["ok"])
        self.assertEqual(status["checkedAt"], "2026-10-01T00:00:00+00:00")
        self.assertIn("attemptedAt", status)

    def test_success_without_new_articles_is_success(self):
        item = {"link": self.article["sourceUrl"], "title": self.article["title"], "description": ""}
        result = self.cycle(("Test", [item], None, "https://example.com/rss"))
        self.assertTrue(result["ok"])
        self.assertEqual(result["successful"], 1)

    def test_fast_cycle_adds_undated_item_once_the_slow_process_dated_it(self):
        # İki Sahil lentində tarix yoxdur: tarixi yavaş proses tapır, sürətli dövrə dates.json-dan oxuyur.
        link = "https://example.com/new"
        day = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
        updater.DATES_FILE.write_text(json.dumps({link: day}), encoding="utf-8")
        item = {"link": link, "title": "Yeni məktəb binası açıldı", "description": "", "image": None}
        with patch.object(updater, "collect_fast", return_value=([("Test", [item], None, "https://example.com/rss")], [], [])), \
             patch.object(updater, "RELABEL_MARK", self.root / "relabeled"), patch.object(updater, "UNDATED_FILE", self.root / "undated.json"), \
             patch.object(updater, "GROUPS_FILE", self.root / "groups.json"), patch.object(updater, "OG_FILE", self.root / "og.json"), \
             contextlib.redirect_stdout(io.StringIO()):
            updater.main(fast=True)
        urls = [a["sourceUrl"] for a in json.loads(updater.OUT_FILE.read_text(encoding="utf-8"))["articles"]]
        self.assertIn(link, urls)

    def test_known_undated_article_gets_its_real_date_fixed(self):
        # Köhnə xəbər «indi» damğası ilə siyahıdadır; lent onu tarixsiz verir — səhifə tarixi tapılanda qeyd düzəlir
        item = {"link": self.article["sourceUrl"], "title": self.article["title"], "description": "", "image": None}
        when = updater._norm_iso(datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=5))
        with patch.object(updater, "_fetch_page_date", return_value=when) as fetched:
            result = self.cycle(("Test", [item], None, "https://example.com/rss"))
        self.assertTrue(result["ok"])
        self.assertEqual(fetched.call_count, 1)
        data = json.loads(updater.OUT_FILE.read_text(encoding="utf-8"))
        self.assertEqual([a["sourceUrl"] for a in data["articles"]], [item["link"]])  # təkrar yaranmır
        self.assertEqual(data["articles"][0]["publishedAt"], when)
        self.assertEqual(result["stats"]["undated"], 0)
        with patch.object(updater, "_fetch_page_date", return_value="") as fetched:  # ikinci dövrə: keşdən, sorğusuz
            self.cycle(("Test", [item], None, "https://example.com/rss"))
        self.assertEqual(fetched.call_count, 0)

    def test_undated_feed_item_gets_page_date_and_is_cached(self):
        item = {"link": "https://example.com/new", "title": "Yeni məktəb açıldı", "description": "", "image": None}
        when = updater._norm_iso(datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=3))  # keş 10 gün saxlayır
        with patch.object(updater, "_fetch_page_date", return_value=when) as fetched:
            result = self.cycle(("Test", [item], None, "https://example.com/rss"))
        self.assertTrue(result["ok"])
        self.assertEqual(fetched.call_count, 1)
        data = json.loads(updater.OUT_FILE.read_text(encoding="utf-8"))
        new = next(a for a in data["articles"] if a["sourceUrl"] == item["link"])
        self.assertEqual(new["publishedAt"], when)
        self.assertEqual(json.loads(updater.DATES_FILE.read_text(encoding="utf-8")), {item["link"]: when})
        self.assertEqual(result["stats"]["undated"], 1)

    def test_cli_failure_has_nonzero_exit_and_no_public_rewrite(self):
        with patch.object(updater, "main", return_value={"ok": False, "successful": 0, "total": 1}), \
             patch.object(updater, "write_public") as public, \
             patch.object(updater.sys, "argv", ["updater.py", "--no-markets", "--no-social"]):
            self.assertEqual(updater.run(), 1)
            public.assert_not_called()

    def test_unexpected_error_has_nonzero_exit(self):
        with patch.object(updater, "main", side_effect=RuntimeError("test")), \
             patch.object(updater.sys, "argv", ["updater.py", "--no-markets", "--no-social"]), \
             contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(updater.run(), 1)


class ResponseLimitTest(unittest.TestCase):
    def test_a_gzip_bomb_stops_at_the_limit(self):
        import gzip, urllib.error
        with patch.object(updater, "MAX_RESPONSE_BYTES", 1000):
            self.assertEqual(updater._gunzip_capped(gzip.compress(b"a" * 900)), b"a" * 900)
            with self.assertRaises(urllib.error.URLError):
                updater._gunzip_capped(gzip.compress(b"a" * 100000))

    def test_a_cut_gzip_answer_is_an_error_and_parts_are_joined(self):
        import gzip, urllib.error
        whole = gzip.compress(b"a" * 5000)
        with self.assertRaises(urllib.error.URLError):
            updater._gunzip_capped(whole[:-10])
        self.assertEqual(updater._gunzip_capped(gzip.compress(b"a") + gzip.compress(b"b") + b"\0\0"), b"ab")
        with patch.object(updater, "MAX_RESPONSE_BYTES", 1000):
            with self.assertRaises(urllib.error.URLError):
                updater._gunzip_capped(gzip.compress(b"a" * 600) + gzip.compress(b"b" * 600))

    def test_a_huge_answer_is_not_read(self):
        import io, urllib.error
        with patch.object(updater, "MAX_RESPONSE_BYTES", 10):
            self.assertEqual(updater._read_capped(io.BytesIO(b"a" * 10)), b"a" * 10)
            with self.assertRaises(urllib.error.URLError):
                updater._read_capped(io.BytesIO(b"a" * 11))

    def test_a_page_that_could_not_be_read_does_not_get_todays_date_at_once(self):
        """Kod auditi 2026-11-29: tarixsiz elementin səhifəsi şəbəkə xətası ilə oxunmayanda «ilk görülmə vaxtı» (indi) dərhal və
        həmişəlik yazılırdı: bir vaxt aşımı günlərlə köhnə yazını lentin başına təzə xəbər kimi çıxarırdı. İndi üç cəhd gözlənilir;
        səhifə oxunub tarix tapılmayanda («») əvvəlki kimi dərhal ilk görülmə vaxtı yazılır."""
        now = datetime.datetime(2026, 10, 28, 9, 0, tzinfo=datetime.timezone.utc)
        item, cache, fails = {"link": "https://x.az/xeber"}, {}, {}
        with patch.object(updater.urllib.request, "urlopen", side_effect=TimeoutError("timed out")):
            self.assertIsNone(updater._fetch_page_date(item["link"]), "şəbəkə xətası «tarix yoxdur» deyil")
            for attempt in (1, 2):
                self.assertEqual(updater.undated_date(item, cache, 5, now=now, fails=fails), ("", 4), f"cəhd {attempt}: tarix yazılmır")
                self.assertEqual((cache, fails), ({}, {item["link"]: attempt}))
            iso, _ = updater.undated_date(item, cache, 5, now=now, fails=fails)
            self.assertEqual((iso, cache), ("2026-10-28T09:00:00+00:00", {item["link"]: "2026-10-28T09:00:00+00:00"}), "üçüncü cəhddən sonra əvvəlki qayda")
            hinted = {"link": "https://x.az/d", "image": "https://x.az/i/2026/10/27/p.jpg"}
            self.assertTrue(updater.undated_date(hinted, cache, 5, now=now, fails=fails)[0].startswith("2026-10-27"), "ünvanda tarix varsa gözlənilmir")
        with patch.object(updater, "_fetch_page_date", return_value=""):
            self.assertEqual(updater.undated_date({"link": "https://x.az/tarixsiz"}, {}, 5, now=now, fails={})[0], "2026-10-28T09:00:00+00:00")
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            with patch.object(updater, "UNDATED_FILE", root / "undated.json"), patch.object(updater, "DATE_FAILS_FILE", root / "fails.json"), \
                    patch.object(updater, "DATES_FILE", root / "dates.json"), patch.object(updater, "OUT_DIR", root), patch.object(updater, "CACHE_DIR", root), \
                    patch.object(updater, "_fetch_page_date", return_value=None):
                (root / "undated.json").write_text(json.dumps([item]), encoding="utf-8")
                updater.resolve_undated()
                self.assertEqual(json.loads((root / "fails.json").read_text(encoding="utf-8")), {item["link"]: 1}, "say yavaş dövrələr arasında saxlanır")
                self.assertEqual(json.loads((root / "dates.json").read_text(encoding="utf-8")), {})

    def test_no_request_goes_to_an_internal_address(self):
        with patch.object(updater.urllib.request, "urlopen", side_effect=AssertionError("sorğu getdi")):
            self.assertEqual(updater._fetch_og("http://169.254.169.254/latest"), "")
            self.assertEqual(updater._fetch_page_date("http://127.0.0.1/"), "")

    def test_a_redirect_to_an_internal_address_is_refused(self):
        import email.message, urllib.error, urllib.request
        handler = updater._SafeRedirect()
        req = urllib.request.Request("https://sayt.az/a")
        with self.assertRaises(urllib.error.HTTPError):
            handler.redirect_request(req, None, 302, "Found", email.message.Message(), "http://169.254.169.254/x")
        self.assertIsNotNone(handler.redirect_request(req, None, 302, "Found", email.message.Message(), "https://sayt.az/b"))


class SectionPagePolicyTest(unittest.TestCase):
    def test_section_page_allows_only_its_own_scripts(self):
        import base64, hashlib, re as _re
        page = updater._page_html("siyaset", "Siyasət", "Təsvir", "<li>x</li>")
        policy = _re.search(r'Content-Security-Policy" content="([^"]+)"', page).group(1)
        self.assertNotIn("unsafe-inline", policy)
        self.assertNotIn("__CSP__", page)
        scripts = _re.findall(r"<script>(.*?)</script>", page, _re.S)
        self.assertEqual(len(scripts), 2)
        for code in scripts:
            digest = base64.b64encode(hashlib.sha256(code.encode()).digest()).decode()
            self.assertIn(f"'sha256-{digest}'", policy)

    def test_pages_paint_the_blank_sheet_in_the_reader_theme(self):
        """Sahib 2026-11-26: «8ulduzu açanda ilk ağ boş ekran açılır sonra sayt». app.css gələnə qədər brauzer boş vərəqi
        color-scheme ilə çəkir: tünd temada ağ olmasın. Paylaşımdan açılan xəbər və bölmə səhifələri də (index.html kimi, PR #355)."""
        for name in ("_STORY_HTML", "_SECTION_HTML"):
            html = getattr(updater, name)
            meta, script = html.find('<meta name="color-scheme" content="dark" />'), html.find("<script>if(top!==self)")
            self.assertGreater(meta, 0, name)
            self.assertLess(meta, script, f"{name}: meta skriptdən əvvəldir (skript onu oxucunun temasına qoyur)")
            self.assertLess(script, html.find("<link"), f"{name}: hər şey üslub faylından əvvəl")
            self.assertIn("""document.querySelector('meta[name="color-scheme"]').content=t""", html, name)


if __name__ == "__main__":
    unittest.main()


class StoryKeyTest(unittest.TestCase):
    """Mənbə domeni + sabit xəbər nömrəsi (2026-11-04, sahibin «pensiya» qeydi): slug dəyişəndə eyni xəbər ikinci dəfə düşmür."""

    def test_key_is_host_plus_stable_number(self):
        k = updater.story_key
        self.assertEqual(k("https://metbuat.az/news/1566209/kohne-basliq.html"), "metbuat.az#1566209")
        self.assertEqual(k("https://metbuat.az/news/1566209/yeni-basliq.html"), "metbuat.az#1566209")
        self.assertEqual(k("https://azertag.az/xeber/basliq_sozleri-4495089"), "azertag.az#4495089")
        self.assertEqual(k("https://www.qafqazinfo.az/news/detail/basliq-527380"), "qafqazinfo.az#527380")
        self.assertEqual(k("https://crossmedia.az/az/article/115842"), "crossmedia.az#115842")
        self.assertEqual(k("https://www.skysports.com/golf/news/12040/13607905/basliq"), "skysports.com#13607905")
        self.assertEqual(k("https://president.az/az/articles/view/74436"), "president.az#74436")

    def test_dates_amounts_and_plain_slugs_give_no_key(self):
        k = updater.story_key
        self.assertIsNone(k("https://x.az/2026/11/04/basliq"))
        self.assertIsNone(k("https://x.az/news/20261104/basliq"))
        self.assertIsNone(k("https://oxu.az/economy/100000-manat-pensiya"))
        self.assertIsNone(k("https://report.az/az/daxili-siyaset/basliq"))
        self.assertIsNone(k("https://x.az/news/1234"))
        self.assertIsNone(k(""))
        self.assertIsNone(k(None))

    def test_same_number_on_another_site_is_another_story(self):
        self.assertNotEqual(updater.story_key("https://a.az/news/12345"), updater.story_key("https://b.az/news/12345"))


class RepeatedPhotoTest(unittest.TestCase):
    """Eyni şəkil 3 xəbərdə: loqo sayılırdı. Xəbər fotosu kimi görünən ünvan (AZƏRTAC-ın bir tədbirin bütün xəbərlərinə qoyduğu foto,
    TASS-ın arxiv fotosu) indi 8 təkrara qədər qalır; loqo yolları (GENERIC_IMG) və adi ünvanlar üçün 3 qalır."""

    def test_event_photo_survives_a_few_repeats_but_a_logo_does_not(self):
        photo = "https://azertag.az/files/2026/3/1200x630/17937966932718921692_1200x630.jpg"
        tass = "https://cdn-media.tass.ru/fit/400x300_b2b00b17/tass/m2/uploads/i/20250116/8011617.jpg"
        self.assertFalse(updater._is_logo(photo, 4))
        self.assertFalse(updater._is_logo(tass, 5))
        self.assertTrue(updater._is_logo(photo, 9))
        self.assertTrue(updater._is_logo("https://marja.az/images/logo.png", 3))
        self.assertTrue(updater._is_logo("https://x.az/site/share.png", 3))
        self.assertFalse(updater._is_logo("https://x.az/site/share.png", 2))
        self.assertFalse(updater._is_logo("", 9))

    def test_fill_og_images_keeps_a_photo_shared_by_three_stories(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = pathlib.Path(tmp)
            photo = "https://azertag.az/files/2026/3/1200x630/17937966932718921692_1200x630.jpg"
            urls = [f"https://azertag.az/xeber/tedbir-{i}" for i in range(3)]
            with patch.object(updater, 'OG_FILE', folder / 'og.json'), patch.object(updater, 'OUT_DIR', folder), patch.object(updater, '_fetch_og', return_value=photo):
                articles = [{'sourceUrl': u} for u in urls]
                updater.fill_og_images(articles)
            self.assertEqual([a.get('imageUrl') for a in articles], [photo] * 3)

class SharePagesTest(unittest.TestCase):
    """Sahibin qeydi (2026-11-04): paylaşılan keçiddə hansı xəbər olduğu görünsün — hər xəbərin og etiketli statik səhifəsi (x/<id>.html)."""
    def rows(self):
        sid = lambda u: updater.hashlib.sha1(u.encode()).hexdigest()[:16]
        return sid, [
            {"id": sid("https://apa.az/1"), "title": "Neft <b>bahalaşdı</b> & manat", "summary": "Brent 80 dolları keçdi.  Ətraflı…", "category": "iqtisadiyyat", "lang": "az", "source": "APA", "sourceUrl": "https://apa.az/1", "publishedAt": "2026-11-04T10:00:00+00:00", "imageUrl": "https://apa.az/i.jpg"},
            {"id": sid("https://report.az/2"), "title": "Şəkilsiz xəbər", "category": "gundem", "lang": "az", "source": "Report", "sourceUrl": "https://report.az/2", "publishedAt": "2026-11-04T11:00:00+00:00"},
            {"id": "1", "title": "Köhnə nömrə", "category": "gundem", "lang": "az", "source": "APA", "sourceUrl": "https://apa.az/3", "publishedAt": "2026-11-04T11:00:00+00:00"},
        ]

    def test_pages_are_written_only_behind_the_flag_and_only_for_hex_ids(self):
        sid, rows = self.rows()
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, "SHARE_PAGES_DIR", pathlib.Path(tmp) / "x"):
            with patch.dict(updater.os.environ, {"SHARE_PAGES": ""}):
                self.assertEqual(updater.write_share_pages(rows), 0)
                self.assertFalse((pathlib.Path(tmp) / "x").exists())
            with patch.dict(updater.os.environ, {"SHARE_PAGES": "1"}):
                self.assertEqual(updater.write_share_pages(rows), 2)
                self.assertEqual(updater.write_share_pages(rows), 0)  # mövcud səhifə təzədən yazılmır
                page = (pathlib.Path(tmp) / "x" / f'{sid("https://apa.az/1")}.html').read_text(encoding="utf-8")
                plain = (pathlib.Path(tmp) / "x" / f'{sid("https://report.az/2")}.html').read_text(encoding="utf-8")
                self.assertFalse((pathlib.Path(tmp) / "x" / "1.html").exists())
        self.assertIn('<meta property="og:title" content="Neft &lt;b&gt;bahalaşdı&lt;/b&gt; &amp; manat" />', page)
        self.assertIn('<meta property="og:description" content="Brent 80 dolları keçdi. Ətraflı…" />', page)
        self.assertIn(f'<meta property="og:url" content="{updater.SITE}x/{sid("https://apa.az/1")}" />', page)
        # Sahib 2026-11-07 (paylaşma yoxlaması): önizləmə şəkli proksidən 1200×630 JPEG — WhatsApp 600 KB-dan böyük şəkli göstərmir,
        # mənbədə silinmiş şəklin yerinə saytın şəkli (default=).
        q = updater.urllib.parse.quote
        self.assertIn(f'<meta property="og:image" content="https://wsrv.nl/?url={q("https://apa.az/i.jpg", safe="")}&amp;w=1200&amp;h=630&amp;fit=cover'
                      f'&amp;a=attention&amp;output=jpg&amp;q=78&amp;default={q(updater.SITE + "assets/og-default.png", safe="")}" />', page)
        self.assertNotIn('http-equiv="refresh"', page, "Facebook robotu meta refresh-i izləyib baş səhifənin kartını götürürdü (2026-11-08)")
        self.assertIn(f'location.replace("{updater.SITE}#/xeber/{sid("https://apa.az/1")}?b=iqtisadiyyat&h=26110410")', page)  # h: arxiv budağının saatı (arxiv.cjs)
        # Yeganə skript: sətri sessionStorage-a qoyub sayta keçid (sahib, 2026-11-07: «keçidlər gözqırpımında»); başqa skript olmur.
        scripts = re.findall(r"<script>.*?</script>", page, re.S)
        self.assertEqual(len(scripts), 1)
        self.assertTrue(scripts[0].startswith('<script>try{sessionStorage.setItem("x:') and scripts[0].endswith(')</script>'))
        self.assertEqual(page.count("<script"), 1)
        self.assertNotIn("{", page.replace(scripts[0], ""))
        self.assertIn(f"{updater.SITE}assets/og-default.png", plain)
        self.assertIn("Report · 2026-11-04", plain)

    def test_a_page_follows_the_picture_and_the_title_that_arrive_later(self):
        """Kod auditi 2026-11-29: səhifə bir dəfə yazılırdı. Xəbər lentə şəkilsiz düşür, şəkli 30 saniyə sonra tapılır — paylaşma
        səhifəsi isə ümumi şəkillə qalırdı (lentdəki 1776 xəbərdən 317-si), Facebook/WhatsApp önizləməsi şəkilsiz çıxırdı."""
        sid, rows = self.rows()
        ident = sid("https://report.az/2")
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, "SHARE_PAGES_DIR", pathlib.Path(tmp) / "x"), patch.dict(updater.os.environ, {"SHARE_PAGES": "1"}):
            page = pathlib.Path(tmp) / "x" / f"{ident}.html"
            sig_file = pathlib.Path(tmp) / ".cache" / "share_sig.json"
            self.assertEqual(updater.write_share_pages(rows), 2)
            self.assertIn("og-default.png\" />", page.read_text(encoding="utf-8"))
            rows[1]["imageUrl"] = "https://report.az/foto.jpg"   # şəkil sonradan tapıldı (fill_fresh_og → apply_og_cache)
            self.assertEqual(updater.write_share_pages(rows), 1, "yalnız dəyişən səhifə")
            self.assertIn("report.az%2Ffoto.jpg", page.read_text(encoding="utf-8"))
            rows[1]["title"] = "Şəkilli xəbər: yeni başlıq"
            self.assertEqual(updater.write_share_pages(rows), 1)
            self.assertIn('og:title" content="Şəkilli xəbər: yeni başlıq"', page.read_text(encoding="utf-8"))
            before = page.stat().st_mtime_ns
            rows[1]["alts"] = [{"id": "c" * 16, "title": "Başqa mənbə", "source": "APA", "sourceUrl": "https://apa.az/9"}]
            self.assertEqual(updater.write_share_pages(rows), 0, "əlavə mənbə önizləməni dəyişmir: main-ə boş yazı olmur")
            self.assertEqual(page.stat().st_mtime_ns, before)
            # Yeni iş: imza faylı yoxdur (pipeline.sh hər işdə yeni qovluqda başlayır). Mövcud səhifə bir dəfə tutuşdurulur.
            sig_file.unlink()
            self.assertEqual(updater.write_share_pages(rows), 0, "önizləməsi eyni olan səhifə yenidən yazılmır")
            self.assertEqual(set(json.loads(sig_file.read_text(encoding="utf-8"))), {sid("https://apa.az/1"), ident})
            sig_file.unlink()
            rows[1]["imageUrl"] = "https://report.az/yeni.jpg"   # köhnə işdən qalmış, önizləməsi köhnəlmiş səhifə
            self.assertEqual(updater.write_share_pages(rows), 1)
            self.assertIn("report.az%2Fyeni.jpg", page.read_text(encoding="utf-8"))
            self.assertEqual(updater.write_share_pages(rows), 0)

    def test_old_pages_are_pruned_with_the_share_index(self):
        sid, rows = self.rows()
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, "SHARE_PAGES_DIR", pathlib.Path(tmp) / "x"), patch.dict(updater.os.environ, {"SHARE_PAGES": "1"}):
            updater.write_share_pages(rows)
            (pathlib.Path(tmp) / "x" / "deadbeefdeadbeef.html").write_text("köhnə", encoding="utf-8")
            self.assertEqual(updater.prune_share_pages({sid("https://apa.az/1")}), 2)
            self.assertEqual(sorted(p.name for p in (pathlib.Path(tmp) / "x").iterdir()), [f'{sid("https://apa.az/1")}.html'])

    def test_feed_headers_carry_the_flag_only_when_pages_are_published(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, "OUT_FILE", pathlib.Path(tmp) / "news.json"), patch.object(updater, "FIRST_FILE", pathlib.Path(tmp) / "first.json"), patch.object(updater, "OG_FILE", pathlib.Path(tmp) / "og.json"):
            data = {"updatedAt": "2026-11-04T10:00:00+00:00", "count": 0, "articles": []}
            with patch.dict(updater.os.environ, {"SHARE_PAGES": "", "NEWS_LANG_FILES": ""}):
                updater.write_news(data)
                updater.write_first([], data["updatedAt"])
                self.assertNotIn("sharePages", (pathlib.Path(tmp) / "news.json").read_text(encoding="utf-8"))
                self.assertNotIn("sharePages", (pathlib.Path(tmp) / "first.json").read_text(encoding="utf-8"))
            with patch.dict(updater.os.environ, {"SHARE_PAGES": "1", "NEWS_LANG_FILES": "1"}):
                updater.write_news(data)
                updater.write_first([], data["updatedAt"])
                for name in ("news.json", "news.ru.json", "first.json"):
                    self.assertTrue(updater.json.loads((pathlib.Path(tmp) / name).read_text(encoding="utf-8")).get("sharePages"), name)


class NewsSizeTest(unittest.TestCase):
    """2026-12-25: günorta news.json büdcə həddini keçdi, hər PR-ın yoxlaması qırmızı oldu."""

    def test_only_the_oldest_ordinary_rows_leave_a_file_that_is_too_large(self):
        word = lambda i, n: updater.hashlib.sha256(f"{i}-{n}".encode()).hexdigest()
        rows = [{"id": str(i), "title": word(i, 0), "summary": word(i, 1), "source": "8ULDUZ" if i == 398 else "APA",
                 "category": "prezident" if i == 399 else "olke", "publishedAt": f"2026-12-25T{23 - i // 60:02}:{59 - i % 60:02}:00+00:00"} for i in range(400)]
        dump = lambda r: json.dumps(r)
        size = lambda r: len(updater.zlib.compress(dump(r).encode(), 9))
        self.assertIs(updater.fit_news(rows, dump), rows, "kiçik fayla toxunulmur")
        limit = int(size(rows) * .9)
        got = updater.fit_news(rows, dump, limit)
        self.assertLessEqual(size(got), limit)
        self.assertGreater(len(got), 330)
        ids = [int(a["id"]) for a in got]
        self.assertEqual(ids, [*range(len(got) - 2), 398, 399], "yalnız ən köhnə adi xəbərlər çıxır, sıra qalır")
        self.assertLess(updater.NEWS_GZ_MAX, json.loads((updater.ROOT / "tests/budce.json").read_text(encoding="utf-8"))["melumat"]["news.json.gz"])


class NationalTeamsTest(unittest.TestCase):
    """Sahib, 2026-11-07: «Milli komandalar» — ölkənin yarışı komanda səhifəsində (faylları .github/scripts/milli.cjs yazır)."""

    def test_national_competitions_are_listed_for_the_team_pages(self):
        doc = {"id": "ml-d", "name": "Millətlər Liqası D", "short": "Millətlər Liqası D", "source": "Vikipediya", "nat": True, "key": "2026", "season": "2026/27",
               "teams": {"azerbaycan": {"name": "Azərbaycan", "logo": ""}, "litva": {"name": "Litva", "logo": ""}},
               "groups": [{"name": "Qrup 2", "rows": [{"team": "azerbaycan", "pos": 1}, {"team": "litva", "pos": 2}]}], "games": []}
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, "TEAM_DIR", pathlib.Path(tmp)):
            self.assertEqual(updater.national_rows(), [], "fayl yoxdursa siyahıya düşmür")
            (pathlib.Path(tmp) / "ml-d.json").write_text(json.dumps(doc), encoding="utf-8")
            (pathlib.Path(tmp) / "ml-a.json").write_text("pozuq", encoding="utf-8")
            rows = updater.national_rows()
        self.assertEqual(rows, [{"id": "ml-d", "name": "Millətlər Liqası D", "short": "Millətlər Liqası D", "source": "Vikipediya", "sport": "football", "nat": True,
                                 "seasons": [{"key": "2026", "label": "2026/27"}], "ready": [{"key": "2026", "label": "2026/27"}], "teams": ["azerbaycan", "litva"]}])


class BulkDatedArchiveTest(unittest.TestCase):
    def test_a_feed_with_unreliable_dates_also_leaves_the_archive(self):
        # 2026-11-07: Marja.az lentindən çıxmışdı, amma arxivdə 38 şəkilsiz, eyni vaxtlı xəbəri İqtisadiyyatın yarısını tuturdu.
        same = "Fri, 06 Nov 2026 17:46:22 +0000"
        bulk = {"at": 1, "items": [{"link": f"https://marja.az/{i}/x", "title": f"x{i}", "pubDate": same} for i in range(updater.BULK_MIN_ITEMS + 5)]}
        fine = {"at": 1, "items": [{"link": f"https://apa.az/{i}", "title": f"y{i}", "pubDate": f"Fri, 06 Nov 2026 {i % 24:02d}:00:00 +0000"} for i in range(updater.BULK_MIN_ITEMS + 5)]}
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, "FEED_CACHE", pathlib.Path(tmp) / "c.json"), patch.object(updater, "SLOW_FEED_CACHE", pathlib.Path(tmp) / "s.json"):
            (pathlib.Path(tmp) / "c.json").write_text(json.dumps({"Marja.az": bulk, "APA": fine}), encoding="utf-8")
            sources = updater.bulk_dated_sources()
        self.assertIn("Marja.az", sources)
        self.assertNotIn("APA", sources)
        self.assertIn('and a.get("source") not in bulk', inspect.getsource(updater.update_archive))


class SocialSharePageTest(unittest.TestCase):
    """Sahib, 2026-11-07: sosial yazını paylaşanda kimə aiddirsə adı başlığın önündə — «İlham Əliyev: başlıq»."""

    def test_share_page_names_the_person_and_opens_the_post(self):
        rows = [{"id": "a" * 16, "who": "prezident", "name": "Prezident İlham Əliyev", "network": "YouTube", "text": "Eşq olsun &amp; Azərbaycan xalqına!",
                 "imageUrl": "https://i4.ytimg.com/vi/x/hq.jpg"},
                {"id": "b" * 16, "who": "birinci-xanim", "name": "Mehriban Əliyeva", "network": "X", "text": "Zəfər Günü"},
                {"id": "zz", "who": "prezident", "text": "id-siz"}]
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            self.assertEqual(updater.write_social_share_pages(rows, root), 2)
            d = root / "bolme" / "prezident" / "s"
            a, b = (d / f'{"a" * 16}.html').read_text(encoding="utf-8"), (d / f'{"b" * 16}.html').read_text(encoding="utf-8")
            self.assertIn('<meta property="og:title" content="İlham Əliyev: Eşq olsun &amp; Azərbaycan xalqına!" />', a)
            self.assertIn('<meta property="og:title" content="Mehriban Əliyeva: Zəfər Günü" />', b)
            self.assertIn(f'<meta property="og:url" content="{updater.SITE}bolme/prezident/s/{"a" * 16}" />', a)
            self.assertIn(f'<script>location.replace("{updater.SITE}#/bolme/prezident?s={"a" * 16}")</script>', a, "oxucu skriptlə keçir; meta refresh yoxdur (Facebook robotu onu izləyirdi, 2026-11-08)")
            self.assertNotIn('http-equiv="refresh"', a)
            self.assertIn("https://wsrv.nl/?url=https%3A%2F%2Fi4.ytimg.com", a)
            self.assertIn(f"{updater.SITE}assets/og-default.png", b, "şəkilsiz yazıda saytın şəkli")
            self.assertIn('name="robots" content="noindex"', a)
            self.assertEqual(updater.write_social_share_pages(rows, root), 0, "dəyişməyən səhifə yazılmır")
            updater.write_social_share_pages(rows[1:], root)
            self.assertEqual(sorted(p.name for p in d.iterdir()), [f'{"b" * 16}.html'], "arxivdən çıxanın səhifəsi silinir")
        self.assertIn("write_social_share_pages(write_social_archive(posts))", (pathlib.Path(updater.__file__)).read_text(encoding="utf-8"))

    def test_pages_are_written_before_the_post_appears_on_the_site(self):
        src = (pathlib.Path(updater.__file__)).read_text(encoding="utf-8")
        body = src[src.index("def update_social():"):src.index("SOCIAL_WHO = ")]
        self.assertLess(body.index("write_social_share_pages(write_social_archive(posts))"), body.index("_write_atomic(SOCIAL_FILE"),
                        "əvvəl səhifə, sonra social.json: saytda görünən yazının səhifəsi eyni yayımda var")
        nf = (pathlib.Path(updater.__file__).parent / "404.html").read_text(encoding="utf-8")
        self.assertIn('<meta property="og:image" content="https://8ulduz.az/assets/og-default.png" />', nf, "səhifə yoxdursa saytın kartı")

class SocialArchiveTest(unittest.TestCase):
    """Sahib, 2026-11-07: paylaşılan sosial yazının keçidi bir neçə saat sonra boş açılırdı (social.json yalnız son yazılar)."""

    def test_shared_posts_stay_for_30_days(self):
        now = datetime.datetime(2026, 11, 7, 12, tzinfo=datetime.timezone.utc)
        iso = lambda days: (now - datetime.timedelta(days=days)).isoformat()
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, "SOCIAL_ARCHIVE_FILE", pathlib.Path(tmp) / "a.json"):
            updater.write_social_archive([{"id": "a" * 16, "publishedAt": iso(1), "text": "köhnə"}], now=now.timestamp())
            rows = updater.write_social_archive([{"id": "b" * 16, "publishedAt": iso(0), "text": "yeni"}, {"id": "a" * 16, "publishedAt": iso(1), "text": "köhnə (təkrar)"}],
                                                now=now.timestamp())
            self.assertEqual([r["id"] for r in rows], ["b" * 16, "a" * 16], "social.json-dan çıxan yazı arxivdə qalır, təkrar yazılmır")
            stamp = (pathlib.Path(tmp) / "a.json").stat().st_mtime_ns
            updater.write_social_archive([], now=now.timestamp())
            self.assertEqual(stamp, (pathlib.Path(tmp) / "a.json").stat().st_mtime_ns, "dəyişməyəndə yazılmır")
            later = updater.write_social_archive([], now=(now + datetime.timedelta(days=29, hours=12)).timestamp())
            self.assertEqual([r["id"] for r in later], ["b" * 16], "30 gündən köhnə yazı silinir")
            (pathlib.Path(tmp) / "a.json").write_text("pozuq", encoding="utf-8")
            self.assertEqual([r["id"] for r in updater.write_social_archive([{"id": "c" * 16, "publishedAt": iso(0)}], now=now.timestamp())], ["c" * 16])
        self.assertIn("write_social_archive(posts)", inspect.getsource(updater.update_social))


class ZugulbaKeepTest(unittest.TestCase):
    """Sahib, 2026-11-07: «keçmiş xəbər var, ardıcıllıqla 44 düzəlməyə bilməz» — Zuğulba mənbə limitinə düşmür."""

    def test_zugulba_items_skip_the_per_source_cap(self):
        src = inspect.getsource(updater.main)
        skip = src.index('Zuğulba xronikası mənbə limitinə düşmür')
        cap = src.index('if n >= source_cap(a.get("source"))')
        self.assertLess(skip, cap, "Zuğulba xəbəri mənbə limitindən əvvəl seçilir")
        self.assertIn('dseen.add(a["sourceUrl"]); uniq.append(a)', src[skip:cap])
        self.assertIn('prez_items = select_prez([a for a in uniq if a["category"] == "prezident"], now_utc)', src, "öz limiti qalır")
        self.assertIn("cutoff, cutoff_prez = now_utc - datetime.timedelta(days=5), now_utc - datetime.timedelta(days=60)", src, "60 gün")


class FirstScreenOgMapTest(unittest.TestCase):
    """first.json og xəritəsi yalnız şəkil qazandıran girişləri daşıyır (sürət, 2026-11-09): eyni ünvan, boş dəyər və lentdə olmayan giriş düşür."""

    def test_write_first_keeps_only_useful_og_entries(self):
        rows = [
            {"id": "a" * 16, "title": "A", "sourceUrl": "https://apa.az/1", "imageUrl": "https://apa.az/1.jpg", "alts": [{"source": "Report", "sourceUrl": "https://report.az/1"}]},
            {"id": "b" * 16, "title": "B", "sourceUrl": "https://apa.az/2", "imageUrl": "https://apa.az/2.jpg"},
            {"id": "c" * 16, "title": "C", "sourceUrl": "https://apa.az/3"},
        ]
        og = {"https://apa.az/1": "https://apa.az/1.jpg", "https://report.az/1": "https://report.az/r.jpg", "https://apa.az/2": "https://apa.az/other.jpg",
              "https://apa.az/3": "", "https://x.az/unref": "https://x.az/u.jpg"}
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, "FIRST_FILE", pathlib.Path(tmp) / "first.json"), \
                patch.object(updater, "first_screen_rows", lambda a: a), patch.object(updater, "_read_json", lambda p, d=None: og):
            updater.write_first(rows, "2026-11-09T10:00:00+00:00")
            out = json.loads((pathlib.Path(tmp) / "first.json").read_text(encoding="utf-8"))
        self.assertEqual(out["og"], {"https://report.az/1": "https://report.az/r.jpg", "https://apa.az/2": "https://apa.az/other.jpg"},
                         "alt mənbənin şəkli və fərqli ehtiyat qalır; eyni ünvan, boş dəyər və lentdə olmayan giriş düşür")
        self.assertEqual(out["count"], 3)
        self.assertEqual([a["id"] for a in out["articles"]], ["a" * 16, "b" * 16, "c" * 16])


class FirstScreenAltsTest(unittest.TestCase):
    """first.json alt mənbələri (büdcə, 2026-11-25): 41 alt mənbəli xəbərlər faylı 80 000 B gzip həddindən çıxarırdı. Sətirdə ən çox 20 tam
    alt mənbə, qalanı yalnız sayılır (nişan və slayderin sırası tam lentlə eynidir); yalnız ilk ekranın oxuduğu sahələr."""

    def write(self, rows, og=None):
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, "FIRST_FILE", pathlib.Path(tmp) / "first.json"), \
                patch.object(updater, "first_screen_rows", lambda a: a), patch.object(updater, "_read_json", lambda p, d=None: og or {}):
            updater.write_first(rows, "2026-11-25T10:00:00+00:00")
            return json.loads((pathlib.Path(tmp) / "first.json").read_text(encoding="utf-8"))

    def test_first_screen_row_has_at_most_20_full_alts_and_only_allowed_fields(self):
        world = next(iter(updater.content_policy.WORLD_SOURCES))
        alts = [{"id": f"{i:016d}", "source": f"Mənbə {i}", "sourceUrl": f"https://m{i}.az/x", "publishedAt": f"2026-11-25T09:{59 - i:02d}:00+00:00",
                 "title": f"Başlıq {i}", "imageUrl": f"https://m{i}.az/x.jpg", "lang": "tr" if i == 3 else "az", "summary": "tam mətn"} for i in range(40)]
        alts[30]["source"] = world
        row = {"id": "a" * 16, "title": "A", "lang": "az", "category": "gundem", "sourceUrl": "https://apa.az/1", "alts": alts}
        out = self.write([row])["articles"][0]["alts"]
        self.assertEqual([x["sourceUrl"] for x in out], [x["sourceUrl"] for x in alts], "say və sıra tam lentlə eynidir: «N mənbə» və slayder dəyişmir")
        full = [x for x in out if "title" in x and x["source"] != world]
        self.assertLessEqual(len(full), updater.FIRST_ALT_FULL)
        self.assertEqual(updater.FIRST_ALT_FULL, 20)
        for x in out:
            self.assertLessEqual(set(x), set(updater.FIRST_ALT_FIELDS), "yalnız ilk ekranın oxuduğu sahələr (id, summary düşür)")
        for x in out[:20]:
            self.assertLessEqual({"source", "sourceUrl", "publishedAt", "title", "imageUrl"}, set(x), "ilk 20-də app.js-in oxuduğu hər sahə qalır")
        self.assertNotIn("lang", out[0], "sətrin dilinə bərabər dil yazılmır (app.js: next.lang || b.lang)")
        self.assertEqual(out[3]["lang"], "tr", "fərqli dil qalır")
        for i, x in enumerate(out[20:], 20):
            self.assertEqual(set(x), {"source", "sourceUrl", "publishedAt", "title"} if i == 30 else {"source", "sourceUrl", "publishedAt"},
                             "20-dən sonra: sayılır, keçid və vaxt qalır; xarici mənbənin başlığı qaydaya görə qalır")
        self.assertEqual(len(row["alts"]), 40)
        self.assertEqual(row["alts"][25]["title"], "Başlıq 25", "tam lentin sətri dəyişmir (news.json eyni siyahıdan yazılır)")

    def test_og_map_is_built_before_alts_are_trimmed(self):
        alts = [{"source": f"M{i}", "sourceUrl": f"https://m{i}.az/x", "publishedAt": "2026-11-25T09:00:00+00:00", "title": "T",
                 "imageUrl": f"https://m{i}.az/x.jpg"} for i in range(25)]
        og = {f"https://m{i}.az/x": f"https://m{i}.az/x.jpg" for i in range(25)}
        out = self.write([{"id": "a" * 16, "title": "A", "sourceUrl": "https://apa.az/1", "alts": alts}], og)
        self.assertEqual(out["og"], {}, "sayılan alt mənbənin og-dəki eyni şəkli xəritəyə keçmir")
        self.assertNotIn("imageUrl", out["articles"][0]["alts"][24])

    def test_rows_without_alts_stay_as_they_are(self):
        row = {"id": "b" * 16, "title": "B", "sourceUrl": "https://apa.az/2"}
        self.assertEqual(self.write([row])["articles"], [row])


class MetalsChangeTest(unittest.TestCase):
    """Kod auditi 2026-11-29: qızıl və gümüşdə qiymət spot (gold-api), «əvvəlki bağlanış» isə fyuçers (Yahoo GC=F, SI=F) idi —
    dəyişmə iki alətin arasındakı fərqi də sayırdı. Həmin günün real rəqəmləri: qızıl +2,40% göstərilirdi, fyuçers +2,91%."""
    SPARK = {"spark": {"result": [{"symbol": "GC=F", "response": [{"meta": {"regularMarketPrice": 3668.5, "previousClose": 3564.6}}]},
                                  {"symbol": "SI=F", "response": [{"meta": {"regularMarketPrice": 43.702, "previousClose": 40.538}}]}]}}

    def fetch(self, yahoo=True):
        def fake(url, *args, **kw):
            if "finance.yahoo.com" in url and yahoo:
                return self.SPARK
            if url.endswith("/price/XAU"):
                return {"price": 3650.0}
            if url.endswith("/price/XAG"):
                return {"price": 43.23}
            raise OSError("şəbəkə yoxdur")
        return fake

    def test_the_change_is_the_change_of_one_instrument(self):
        with patch.object(updater, "fetch_json", self.fetch()), contextlib.redirect_stdout(io.StringIO()):
            res = updater.get_commodities()
        pct = lambda r: (r["value"] - r["prev"]) / r["prev"] * 100
        self.assertEqual((res["XAU"]["value"], res["XAG"]["value"], res["XAU"]["src"]), (3650.0, 43.23, "gold-api.com"), "göstərilən qiymət spot qalır")
        self.assertAlmostEqual(pct(res["XAU"]), (3668.5 - 3564.6) / 3564.6 * 100, places=6)
        self.assertAlmostEqual(pct(res["XAG"]), (43.702 - 40.538) / 40.538 * 100, places=6)
        self.assertAlmostEqual(round(pct(res["XAU"]), 2), 2.91)

    def test_without_the_futures_quote_no_change_is_shown(self):
        with patch.object(updater, "fetch_json", self.fetch(yahoo=False)), contextlib.redirect_stdout(io.StringIO()):
            res = updater.get_commodities()
        self.assertEqual((res["XAU"]["value"], res["XAU"]["prev"]), (3650.0, None), "uydurma dəyişmə yazılmır")


class LiveScoresTest(unittest.TestCase):
    """Bu günün oyunları (sahib 2026-11-20: «pulsuz həll»): football-data.org pulsuz planı, açar yoxdursa heç nə."""
    DOC = {"matches": [
        {"competition": {"code": "PL"}, "status": "IN_PLAY", "utcDate": "2026-11-20T15:00:00Z", "homeTeam": {"shortName": "Arsenal"},
         "awayTeam": {"shortName": "Chelsea"}, "score": {"fullTime": {"home": 1, "away": 0}}},
        {"competition": {"code": "PD"}, "status": "TIMED", "utcDate": "2026-11-20T18:00:00Z", "homeTeam": {"shortName": "Barça"},
         "awayTeam": {"shortName": "Sevilla"}, "score": {"fullTime": {"home": None, "away": None}}},
        {"competition": {"code": "XX"}, "status": "IN_PLAY", "utcDate": "2026-11-20T15:00:00Z", "homeTeam": {"name": "A"}, "awayTeam": {"name": "B"}, "score": {}},
        {"competition": {"code": "SA"}, "status": "FINISHED", "utcDate": "2026-11-19T15:00:00Z", "homeTeam": {"shortName": "Roma"},
         "awayTeam": {"shortName": "Lazio"}, "score": {"fullTime": {"home": 2, "away": 2}}},
        {"competition": {"code": "FL1"}, "status": "FINISHED", "utcDate": "2026-11-20T12:00:00Z", "homeTeam": {"shortName": "<script>"},
         "awayTeam": {"shortName": "PSG"}, "score": {"fullTime": {"home": 1, "away": 1}}}]}

    def test_rows_are_today_known_competitions_live_first(self):
        rows = updater.parse_live(self.DOC, "2026-11-20")
        self.assertEqual([(r["c"], r["s"]) for r in rows], [("PL", "live"), ("PD", "ns")])
        self.assertEqual((rows[0]["hs"], rows[0]["as"]), (1, 0))
        self.assertNotIn("hs", rows[1], "başlamayan oyunun hesabı yoxdur")

    def test_a_failed_main_source_keeps_the_other_competitions_and_days(self):
        """Kod auditi 2026-11-29: football-data.org bir dəfə cavab verməyəndə ehtiyat (OpenLigaDB: Bundesliqa və ÇL, bu gün) bütün
        siyahını əvəz edirdi — Premyer Liqa, La Liqa və dünənki/sabahkı oyunlar canli.json-dan silinirdi."""
        day = datetime.datetime.now(datetime.timezone.utc).astimezone(updater.BAKU).date()
        at = lambda d, h: datetime.datetime(d.year, d.month, d.day, h, 0, tzinfo=updater.BAKU).astimezone(datetime.timezone.utc).isoformat(timespec="seconds")
        yesterday, tomorrow = day - datetime.timedelta(days=1), day + datetime.timedelta(days=1)
        old = [{"c": "PL", "t": at(day, 19), "s": "live", "h": "Arsenal", "a": "Chelsea", "hs": 1, "as": 0},
               {"c": "BL1", "t": at(day, 18), "s": "ns", "h": "Bayern", "a": "Dortmund"},
               {"c": "BL1", "t": at(yesterday, 18), "s": "ft", "h": "Leipzig", "a": "Köln", "hs": 2, "as": 1},
               {"c": "CL", "t": at(tomorrow, 23), "s": "ns", "h": "Real Madrid", "a": "Inter"},
               {"c": "PD", "t": at(tomorrow, 21), "s": "ns", "h": "Barça", "a": "Sevilla"}]
        fresh = [{"c": "BL1", "t": at(day, 18), "s": "live", "h": "Bayern", "a": "Dortmund", "hs": 1, "as": 1}]
        with tempfile.TemporaryDirectory() as d, patch.dict(os.environ, {"FOOTBALL_DATA_KEY": "k", "API_FOOTBALL_KEY": ""}), \
             patch.object(updater, "LIVE_FILE", pathlib.Path(d) / "canli.json"), patch.object(updater, "OUT_DIR", pathlib.Path(d)), \
             patch.object(updater, "fetch", side_effect=urllib.error.HTTPError("u", 429, "çox sorğu", None, None)), \
             patch.object(updater, "openliga_live", return_value=fresh), patch.object(updater, "_live_due", return_value=True), \
             contextlib.redirect_stdout(io.StringIO()):
            updater.LIVE_FILE.write_text(json.dumps({"day": day.isoformat(), "checkedAt": at(day, 1), "matches": old}), encoding="utf-8")
            updater.update_live_scores()
            rows = json.loads(updater.LIVE_FILE.read_text(encoding="utf-8"))["matches"]
        key = lambda r: (r["c"], r["h"], r["s"])
        self.assertEqual(sorted(map(key, rows)), sorted([("PL", "Arsenal", "live"), ("BL1", "Bayern", "live"), ("BL1", "Leipzig", "ft"),
                                                         ("CL", "Real Madrid", "ns"), ("PD", "Barça", "ns")]))
        self.assertEqual(next(r for r in rows if r["h"] == "Bayern")["hs"], 1, "ehtiyat mənbənin verdiyi oyun yenilənir")
        self.assertEqual(updater.merge_live_fallback(old, []), old, "ehtiyat boşdursa heç nə silinmir")
        self.assertEqual(updater.merge_live_fallback([], fresh), fresh, "günün ilk sorğusu: yalnız ehtiyat sətirlər")

    def test_the_fallback_does_not_show_a_postponed_game_as_live_all_day(self):
        """Kod auditi 2026-11-29: OpenLigaDB ehtiyatında başlama vaxtı keçmiş, «bitdi» işarəsi olmayan oyun bütün gün «canlı» qalırdı."""
        # Saat sabitdir (şənbə, Bakı 22:00): əvvəl sınaq əsl saatla işləyirdi və Bakı vaxtı 00:00–01:00 arasında düşürdü (2026-11-30).
        state = self.fallback(datetime.datetime(2026, 11, 28, 18, 0, tzinfo=datetime.timezone.utc))
        self.assertEqual(state, {"Bayern": "live", "Freiburg": "ft"},
                         "Leipzig 5 saat əvvəl başlamalı idi, bitməyib: təxirə salınıb və ya mənbə gecikir — göstərilmir")

    @staticmethod
    def fallback(now, ucl=()):
        """OpenLigaDB ehtiyatının cavabı `now` anında: Bundesliqada 1 saat əvvəl başlamış, 5 saat əvvəl başlayıb bitməmiş və 5 saat
        əvvəl başlayıb bitmiş oyun; `ucl` — ÇL oyunları (neçə saat əvvəl, ev sahibi, bitibmi). Nəticə: {ev sahibi: vəziyyət}."""
        def m(hours_ago, home, finished=False):
            return {"matchDateTimeUTC": (now - datetime.timedelta(hours=hours_ago)).strftime("%Y-%m-%dT%H:%M:%SZ"), "matchIsFinished": finished,
                    "team1": {"teamId": -1, "teamName": home}, "team2": {"teamId": -2, "teamName": "Qonaq"},
                    "goals": [{"scoreTeam1": 1, "scoreTeam2": 0}], "matchResults": [{"resultTypeKind": "After90Minutes", "pointsTeam1": 1, "pointsTeam2": 0}]}
        games = {"/bl1": [m(1, "Bayern"), m(5, "Leipzig"), m(5, "Freiburg", True)], "/ucl": [m(*g) for g in ucl]}
        with patch.object(updater, "_openliga_json", side_effect=lambda path: games[path[path.rindex("/"):]]):
            return {r["h"]: r["s"] for r in updater.openliga_live(now.astimezone(updater.BAKU).date().isoformat(), now)}

    def test_the_fallback_reads_a_game_that_runs_past_baku_midnight(self):
        """2026-11-30: gün Bakı vaxtı ilədir, Avropanın axşam oyunu isə gecəyarısını keçir (Bundesliqa 20:30 CET = Bakı 23:30). Belə
        oyun 00:00-dan sonra «dünənki» sayılıb ehtiyat mənbədən oxunmurdu: hesabı donurdu, günün ilk sorğusunda fayla düşmürdü."""
        utc = lambda h, mi: datetime.datetime(2026, 11, 28, h, mi, tzinfo=datetime.timezone.utc)
        both = {"Bayern": "live", "Freiburg": "ft"}
        # Bakı 00:00, 00:30, 00:59 (ilin son gecəsi də): 1 saat əvvəl başlamış oyun dünənə düşür və gedir — turnirin dünənki günü oxunur.
        for now in (utc(20, 0), utc(20, 30), utc(20, 59), datetime.datetime(2026, 12, 31, 20, 30, tzinfo=datetime.timezone.utc)):
            with self.subTest(baki=now.astimezone(updater.BAKU).strftime("%d.%m %H:%M")):
                self.assertEqual(self.fallback(now), both)
        # Bakı 23:59 və 12:00: hər üç oyun bu gündədir — cavab eynidir.
        for now in (utc(19, 59), utc(8, 0)):
            with self.subTest(baki=now.astimezone(updater.BAKU).strftime("%H:%M")):
                self.assertEqual(self.fallback(now), both)
        # Bakı 01:00 və 03:59: gedən oyun artıq bu gün başlayıb, dünən başlamış davam edən oyun yoxdur — dünənki gün oxunmur.
        for now in (utc(21, 0), utc(23, 59)):
            with self.subTest(baki=now.astimezone(updater.BAKU).strftime("%H:%M")):
                self.assertEqual(self.fallback(now), {"Bayern": "live"})
        # Dünənki gün yalnız oyunu hələ davam edən (son 4 saatda başlamış) turnir üçün oxunur: ÇL-in dünən günorta bitmiş oyunu qayıtmır,
        # 2 saat əvvəl başlamışı isə qayıdır.
        self.assertNotIn("Inter", self.fallback(utc(20, 30), ucl=[(8, "Inter", True)]))
        self.assertEqual(self.fallback(utc(20, 30), ucl=[(8, "Inter", True), (2, "Real Madrid")]).get("Real Madrid"), "live")
        self.assertEqual(self.fallback(utc(20, 30), ucl=[(8, "Inter", True), (2, "Real Madrid")]).get("Inter"), "ft", "turnirin günü bütöv qaytarılır")
        # Yazı yolu: gecəyarısından sonrakı ilk sorğuda əsas mənbə cavab vermir — gedən oyun fayla düşür, dünənki günün qalan sətirləri
        # (başqa turnir) silinmir, eyni oyun iki dəfə yazılmır.
        now = utc(20, 30)
        iso = lambda hours_ago: (now - datetime.timedelta(hours=hours_ago)).isoformat(timespec="seconds")
        old = [{"c": "BL1", "t": iso(1), "s": "live", "h": "FC Bayern", "a": "Qonaq", "hs": 0, "as": 0},
               {"c": "PL", "t": iso(3), "s": "ft", "h": "Arsenal", "a": "Chelsea", "hs": 2, "as": 0}]
        fresh = [{"c": "BL1", "t": iso(1), "s": "live", "h": "Bayern", "a": "Qonaq", "hs": 1, "as": 0}]
        self.assertEqual([(r["c"], r["h"], r.get("hs")) for r in updater.merge_live_fallback(old, fresh)], [("PL", "Arsenal", 2), ("BL1", "Bayern", 1)])

    def test_no_key_no_request_no_file(self):
        with tempfile.TemporaryDirectory() as d, patch.dict(os.environ, {"FOOTBALL_DATA_KEY": "", "API_FOOTBALL_KEY": ""}), \
             patch.object(updater, "LIVE_FILE", pathlib.Path(d) / "canli.json"), patch.object(updater, "fetch") as f:
            updater.update_live_scores()
            f.assert_not_called()
            self.assertFalse((pathlib.Path(d) / "canli.json").exists())

    def test_key_goes_only_in_header_and_step_is_slow(self):
        src = inspect.getsource(updater.update_live_scores)
        self.assertIn('headers={"X-Auth-Token": fd_key', src)
        self.assertIn('headers={"x-apisports-key": af_key', src)
        self.assertNotIn("print(fd_key", src)
        self.assertNotIn("print(af_key", src)
        self.assertNotIn("print(key", src)
        self.assertIn("update_live_scores", inspect.getsource(updater.slow_cycle))

    def test_api_football_rows_have_minute_and_known_leagues_only(self):
        doc = {"response": [
            {"fixture": {"date": "2026-11-20T16:00:00+00:00", "status": {"short": "2H", "elapsed": 67}}, "league": {"id": 419},
             "teams": {"home": {"name": "Qarabağ"}, "away": {"name": "Neftçi"}}, "goals": {"home": 2, "away": 1}},
            {"fixture": {"date": "2026-11-20T17:00:00+00:00", "status": {"short": "NS", "elapsed": None}}, "league": {"id": 203},
             "teams": {"home": {"name": "Galatasaray"}, "away": {"name": "Fenerbahçe"}}, "goals": {"home": None, "away": None}},
            {"fixture": {"date": "2026-11-20T17:00:00+00:00", "status": {"short": "1H", "elapsed": 10}}, "league": {"id": 39},
             "teams": {"home": {"name": "Arsenal"}, "away": {"name": "Chelsea"}}, "goals": {"home": 0, "away": 0}}]}
        rows = updater.parse_af(doc, "2026-11-20")
        self.assertEqual([(r["c"], r["s"], r.get("min")) for r in rows], [("AZE", "live", 67), ("TSL", "ns", None)])
        self.assertEqual((rows[0]["hs"], rows[0]["as"]), (2, 1))

    def test_api_football_budget_spreads_over_the_match_hours(self):
        now = datetime.datetime(2026, 11, 20, 12, 0, tzinfo=datetime.timezone.utc)
        self.assertEqual(updater._af_due({"used": 0}, [], now), "plan", "günün cədvəli birinci")
        self.assertIsNone(updater._af_due({"used": updater.AF_DAILY}, [], now), "limit bitib: sorğu yoxdur")
        plan = {"used": 1, "plan": now.isoformat(), "at": now.isoformat()}
        later = [{"s": "ns", "t": (now + datetime.timedelta(hours=5)).isoformat()}]
        self.assertIsNone(updater._af_due(plan, later, now + datetime.timedelta(minutes=10)), "oyun yoxdur: canlı sorğu yoxdur")
        live = [{"s": "live", "t": now.isoformat()}]
        self.assertEqual(updater._af_due(plan, live, now + datetime.timedelta(minutes=5)), "live")
        self.assertIsNone(updater._af_due(plan, live, now + datetime.timedelta(minutes=2)), "4 dəqiqədən tez yox")
        self.assertLessEqual(updater.AF_DAILY, 100)

    def test_week_window_keeps_recent_results_and_next_games(self):
        days = {"2026-11-19", "2026-11-20"}
        rows = updater.parse_live(self.DOC, days)
        self.assertIn(("SA", "ft"), [(r["c"], r["s"]) for r in rows], "dünənki nəticə liqa görünüşü üçün qalır")
        self.assertGreaterEqual(updater.LIVE_BACK + updater.LIVE_AHEAD + 1, 7, "bir həftəlik pəncərə")
        self.assertLessEqual(updater.LIVE_BACK + updater.LIVE_AHEAD, 10, "football-data.org pulsuz planı ən çox 10 gün")
