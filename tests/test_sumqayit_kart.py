"""Sahib, 2026-12-06 20:56 (Bakı): Zuğulba karuselində «Sumqayıtda 34 yaşlı kişinin meyiti tapıldı» (Axar.az, «11 MƏNBƏ») kartı
Tramp şəkli ilə, Dünya bölməsində idi, altında isə başqa hadisənin — «79 yaşlı kişi 87 yaşlı qayınanasını tava ilə öldürdü» — 9 mənbəsi
vardı («bu sayt nə vaxt tam düzgün işləyəcək?»). Üç ayrı qüsur, hər biri real nümunə ilə:

1) Yad şəkil. Axar.az 1155833 nömrəsini əvvəl «Tramp o dəhşətli gündən yazdı» (Planet, tramp-2026.jpg) xəbərinə vermiş, sonra eyni
   nömrəyə Sumqayıt xəbərini (Hadisə, meyit.jpg) yazmışdı; story_key yolu yalnız başlığı yeniləyirdi. Teleqrafın sətri isə səhv
   qrupdakı Tia.az-ın fotosunu «borc» almışdı və lent öz fotosunu verəndə də onu saxlayırdı. Ümumi qoruma: səhifənin og:image-i üstündür
   (yavaş dövrə yoxlayır, sürətli dövrə yalnız faylı oxuyur).
2) Səhv bölmə. Bölmə köhnə Tramp başlığından qalmışdı; yerli mənbənin başlığında Azərbaycan yer adı varsa Dünya olmur.
3) Qarışıq hadisə. Ortaq yalnız «Sumqayıt + yaşlı + ölüm» idi; başlıqlardakı fərqli yaşlar (34 / 87) ayrı hadisədir.

Saat dondurulub: qruplaşma yalnız sətirlərin bir-birinə nisbətən vaxtını, yoxlama isə ötürülən «now»-u işlədir.
"""
import datetime
import email.utils
import inspect
import json
import pathlib
import tempfile
import time
import unittest
from unittest.mock import patch

import updater

NOW = datetime.datetime(2026, 12, 6, 17, 0, tzinfo=datetime.timezone.utc)

# data/news.json (origin/main, 2026-12-06 16:58 UTC), id 53b87c8b0a367969: əsas sətir və 10 alt mənbə — dəyişməz nüsxə.
SUMQAYIT = [
    ("Axar.az", "https://axar.az/news/planet/1155833.html", "2026-12-06T15:08:00+00:00", "Sumqayıtda 34 yaşlı kişinin meyiti tapıldı", "Seymur Vəlibəyli"),
    ("Teleqraf", "https://teleqraf.az/news/hadise/578758.html", "2026-12-06T15:08:00+00:00", "Sumqayıtda kişi meyiti tapıldı", ""),
    ("Publika.az", "https://publika.az/news/hadise/651790.html", "2026-12-06T07:58:00+00:00", "Sumqayıtda 87 yaşlı qadın tava ilə öldürüldü", ""),
    ("Tia.az", "https://tribuna.az/sumqayitda-79-yasli-kisi-87-yasli-qayinanasini-tava-ile-oldurdu/", "2026-12-06T07:32:26+00:00",
     "Sumqayıtda 79 yaşlı kişi 87 yaşlı qayınanasını tava ilə öldürdü", ""),
    ("Konkret.az", "https://konkret.az/sumqayitda-kureken-qayinanasini-oldurdu/", "2026-12-06T05:43:07+00:00",
     "Sumqayıtda kürəkən 87 yaşlı qayınanasını tava ilə öldürüldü", ""),
    ("News24.az", "https://news24.az/hadise/87-yal-qaynanasn-tava-il-ldrd-sumqaytda-dhtli-hadis", "2026-12-06T05:40:00+00:00",
     "87 yaşlı qayınanasını tava ilə öldürdü – Sumqayıtda dəhşətli hadisə", ""),
    ("Nocomment.az", "https://nocomment.az/hadise/sumqayitda-87-yasli-qadin-tava-ile-doyulerek-olduruldu-saxlanilan-var-564274", "2026-12-06T05:37:00+00:00",
     "Sumqayıtda 87 yaşlı qadın tava ilə döyülərək öldürüldü – SAXLANILAN VAR", ""),
    ("Oxu.az", "https://oxu.az/kriminal/sumqayitda-dehsetli-qetl-yasli-qadin-metbex-tavasi-ile-olduruldu", "2026-12-06T05:32:00+00:00",
     "Sumqayıtda dəhşətli qətl: Yaşlı qadın mətbəx tavası ilə öldürüldü", ""),
    ("Bizim.Media", "https://bizim.media/az/cemiyyet/651491/87-yasli-qadin-tava-ile-olduruldu-kurekeni-saxlanildi/", "2026-12-06T05:30:58+00:00",
     "87 yaşlı qadın tava ilə öldürüldü - Kürəkəni saxlanıldı", ""),
    ("Qafqazinfo", "https://www.qafqazinfo.az/news/detail/87-yasli-qadin-tava-ile-olduruldu-kurekeni-saxlanildi-530936", "2026-12-06T05:26:00+00:00",
     "87 yaşlı qadın tava ilə öldürüldü", ""),
    ("Modern.az", "https://modern.az/az/hadise/857541/sumqayitda-79-yasli-kisi-87-yasli-qayinanasini-tava-ile-oldurdu/", "2026-12-06T05:23:00+00:00",
     "Sumqayıtda 79 yaşlı kişi 87 yaşlı qayınanasını tava ilə öldürdü", ""),
]
MEYIT = {"Axar.az", "Teleqraf"}
TAVA = {s for s, *_ in SUMQAYIT} - MEYIT


def rows(data=SUMQAYIT, category="bolgeler"):
    return [{"id": src, "source": src, "sourceUrl": url, "publishedAt": at, "title": title, "summary": summ, "category": category, "lang": "az"}
            for src, url, at, title, summ in data]


def sites(cards):
    return sorted((sorted({c["source"], *(x["source"] for x in c.get("alts") or [])}) for c in cards), key=len)


class MixedEventTest(unittest.TestCase):
    """3) Fərqli yaşlar və yalnız «şəhər + yaşlı + ölüm» ortaqlığı bir hadisə deyil; düzgün birləşmələr qalır."""

    def test_the_owners_card_splits_into_the_two_real_events(self):
        for order in (rows(), list(reversed(rows()))):
            with self.subTest(order=order[0]["source"]):
                self.assertEqual(sites(updater.group_duplicates([dict(r) for r in order])), [sorted(MEYIT), sorted(TAVA)])

    def test_different_ages_are_different_people(self):
        axar, _tel, publika, tia, *_ = rows()
        self.assertEqual(updater._title_ages(tia["title"]), {79, 87})
        self.assertTrue(updater._event_conflict(publika, axar))
        self.assertTrue(updater._event_conflict(tia, axar))
        self.assertEqual(updater._same_event(publika, axar), 0)
        self.assertFalse(updater._event_conflict(publika, tia), "87 hər ikisində var")
        # Mənbələr yaşı bir il fərqlə yaza bilər; yaşı olmayan başlıq ziddiyyət yaratmır.
        self.assertFalse(updater._age_conflict({"title": "Bakıda 34 yaşlı kişi öldü"}, {"title": "Bakıda 35 yaşlı kişi öldü"}))
        self.assertFalse(updater._age_conflict(axar, {"title": "Sumqayıtda kişi meyiti tapıldı"}))
        self.assertEqual(updater._title_ages("34-летний мужчина"), {34})
        self.assertEqual(updater._title_ages("18 yaşdan yuxarı vətəndaşlar"), frozenset(), "yaş həddi adamın yaşı deyil")

    def test_city_old_and_death_alone_are_not_one_event(self):
        """Yaşsız başlıq da yalnız «Sumqayıt + yaşlı + ölüm» ilə Axar kartına qoşulmur; eyni hadisənin öz detalı (tava, 87) qoşur."""
        axar, teleqraf, publika, tia, *_ = rows()
        oxu = next(r for r in rows() if r["source"] == "Oxu.az")
        self.assertEqual(updater._same_event(oxu, axar), 0)
        self.assertEqual(updater._same_event(teleqraf, tia), 0, "«kişi» ümumi sözdür")
        self.assertGreaterEqual(updater._same_event(teleqraf, axar), 1, "meyit tapıldı — eyni hadisə")
        self.assertGreaterEqual(updater._same_event(oxu, publika), 1, "tava — eyni hadisə")
        self.assertGreaterEqual(updater._same_event(tia, publika), 1, "eyni yaş (87) və tava")

    def test_the_fast_cycle_drops_the_cached_wrong_members(self):
        """Yavaş prosesin köhnə qrup faylı (səhv kart) sürətli dövrədə də təmizlənir: yaşı fərqli alt mənbə Axar kartından çıxır."""
        live = rows()
        cached = {live[0]["sourceUrl"]: [updater._compact_alt(r) for r in live[1:]]}
        with tempfile.TemporaryDirectory() as tmp, patch.object(updater, "GROUPS_FILE", pathlib.Path(tmp) / "groups.json"):
            updater.GROUPS_FILE.write_text(json.dumps(cached), encoding="utf-8")
            card = next(c for c in updater.apply_groups([live[0]]) if c["source"] == "Axar.az")
        kept = {x["source"] for x in card.get("alts") or []}
        self.assertFalse(kept & {"Publika.az", "Tia.az", "Konkret.az", "News24.az", "Nocomment.az", "Bizim.Media", "Qafqazinfo", "Modern.az"}, kept)
        self.assertIn("Teleqraf", kept)

    def test_a_fresh_story_with_another_age_is_not_attached(self):
        axar, _tel, publika, *_ = rows()
        fresh = dict(publika, title="Sumqayıtda 87 yaşlı kişinin meyiti tapıldı", publishedAt=(NOW - datetime.timedelta(minutes=5)).isoformat())
        base = dict(axar, publishedAt=(NOW - datetime.timedelta(minutes=20)).isoformat())
        self.assertEqual(len(updater.attach_fresh([fresh, base], now=NOW)), 2)

    def test_correct_merges_of_the_same_day_stay_together(self):
        """Eyni gün canlı lentdəki düzgün kartlar (data/news.json, 2026-12-06 16:58 UTC; alt mənbələrin xülasəsi lentdə yoxdur):
        şəhər adı + hadisənin öz detalı (tövlə, piyada, 15 yaş) birləşdirir. Bu kartlar dəyişiklikdən əvvəl də belə idi."""
        goycay = [
            ("Metbuat", "https://metbuat.az/news/1568181/goycayda-teserrufatda-yangin-bas-verdi.html", "2026-12-06T14:48:00+00:00",
             "Göyçayda təsərrüfatda yanğın baş verdi", "Göyçay rayonunda yanğın hadisəsi baş verib.Metbuat.az-ın bölgə müxbirinin verdiyi məlumata görə, "
             "hadisə saat 17:00 radələrində rayonun Cəyirli kəndində qeydə alınıb. Belə ki, kənd sakini 1975-ci il təvəllüdlü Mahmudov…"),
            ("Moderator.az", "https://moderator.az/az/hadise/1043076/gycay-sakinine-aid-tvle-ve-yaxinliqdaki-konteyner-yanib/", "2026-12-06T16:43:00+00:00",
             "Göyçay sakininə aid tövlə və yaxınlıqdakı konteyner yanıb", ""),
            ("Sia.az", "https://sia.az/az/news/event/1378892.html", "2026-12-06T16:18:00+00:00", "Göyçay sakininə aid tövlə və yaxınlıqdakı konteyner yanıb", ""),
            ("APA", "https://apa.az/domestic-policy/goycay-sakinine-aid-tovle-ve-yaxinliqdaki-konteyner-yanib-1020222", "2026-12-06T16:07:28+00:00",
             "Göyçay sakininə aid tövlə və yaxınlıqdakı konteyner yanıb", ""),
            ("Bizim.Media", "https://bizim.media/az/cemiyyet/651587/goycayda-tovle-ve-80-ton-ot-baglamasi-yandi-foto-video/", "2026-12-06T15:33:27+00:00",
             "Göyçayda tövlə və 80 ton ot bağlaması yandı - Foto-Video", "")]
        astara = [
            ("Nocomment.az", "https://nocomment.az/hadise/astarada-avtomobilin-vurdugu-yeniyetme-xestexanada-olub-564352", "2026-12-06T10:02:00+00:00",
             "Astarada avtomobilin vurduğu yeniyetmə xəstəxanada ölüb", "Astara rayonunda avtomobilin vurduğu 15 yaşlı yeniyetmə xəstəxanada vəfat edib. "
             "NOCOMMENT.az xəbər verir ki, hadisə saat 03:00 radələrində rayonun Şiyəkəran kəndi ərazisində baş verib. Belə ki, Astara rayon sakini Səfər…"),
            ("Oxu24.com", "https://oxu24.com/az/cemiyyet/179431/astarada-avtomobilin-vurdugu-15-yasli-piyada-xestexanada-olub", "2026-12-06T13:50:00+00:00",
             "Astarada avtomobilin vurduğu 15 yaşlı piyada xəstəxanada ölüb", ""),
            ("Publika.az", "https://publika.az/news/hadise/651817.html", "2026-12-06T12:01:00+00:00", "Avtomobilin vurduğu 15 yaşlı yeniyetmə xəstəxanada öldü", ""),
            ("Xezerxeber", "https://xezerxeber.az/az/region/avtomobilin-vurdugu-15-yasli-yeniyetme-xestexanada-vefat-edib", "2026-12-06T12:00:00+00:00",
             "Avtomobilin vurduğu 15 yaşlı yeniyetmə xəstəxanada vəfat edib", ""),
            ("Yurd.Media", "https://yurd.media/hadise/astarada-avtomobil-yeniyetmeni-vuraraq-oldurub", "2026-12-06T11:38:00+00:00",
             "Astarada avtomobil yeniyetməni vuraraq öldürüb", ""),
            ("Axar.az", "https://axar.az/news/toplum/1155766.html", "2026-12-06T11:28:00+00:00", "Astarada avtomobil yeniyetməni vurub öldürdü", ""),
            ("News24.az", "https://news24.az/hadise/astarada-masin-15-yasli-piyadani-vurdu-xestexanada-olub", "2026-12-06T11:15:00+00:00",
             "Astarada maşın 15 yaşlı piyadanı vurdu, xəstəxanada ölüb", ""),
            ("Qafqazinfo", "https://www.qafqazinfo.az/news/detail/avtomobilin-vurdugu-15-yasli-piyada-xestexanada-oldu-530964", "2026-12-06T11:03:00+00:00",
             "Avtomobilin vurduğu 15 yaşlı piyada xəstəxanada öldü", ""),
            ("Modern.az", "https://modern.az/az/hadise/857521/astarada-avtomobil-piyadani-vuraraq-oldurub/", "2026-12-05T19:40:00+00:00",
             "Astarada avtomobil piyadanı vuraraq öldürüb", ""),
            ("Report", "https://report.az/hadise/astarada-avtomobil-piyadani-vuraraq-oldurubb", "2026-12-05T19:29:39+00:00",
             "Astarada avtomobil piyadanı vuraraq öldürüb", "")]
        # Qətl şübhəlisinin saxlanması ilə dünənki cibgirlik xəbəri canlı lentdə bir kartda idi: ortaq yalnız «Sumqayıt + şəxs + saxlanılıb».
        arrest = [
            ("Moderator.az", "https://moderator.az/az/hadise/1042999/qayinanasini-ldurmekde-subheli-bilinen-sexs-saxlanilib/", "2026-12-06T08:15:05+00:00",
             "Qayınanasını öldürməkdə şübhəli bilinən şəxs saxlanılıb", "Sumqayıtda qətl hadisəsi baş verib. Moderator.az xəbər verir ki, hadisə dekabrın 5-də "
             "saat 23 radələrində şəhərin Qurd dərəsi bağlar sahəsində qeydə alınıb. 1939-cu il təvəllüdlü Ella Diçenko yaşadığı evdə mətbəx tavası…"),
            ("525.az", "https://525.az/news/344710-sumqayitda-cibgirlik-eden-sexs-saxlanilib", "2026-12-05T10:00:33+00:00", "Sumqayıtda cibgirlik edən şəxs saxlanılıb", ""),
            ("Sia.az", "https://sia.az/az/news/event/1378777.html", "2026-12-05T09:40:00+00:00", "Sumqayıtda cibgirlik edən şəxs saxlanılıb", ""),
            ("İnterPress", "https://interpress.az/sumqayitda-cibgirlik-eden-sexs-saxlanilib.html", "2026-12-05T09:37:42+00:00", "Sumqayıtda cibgirlik edən şəxs saxlanılıb", "")]
        for data in (goycay, astara):
            for order in (data, list(reversed(data))):
                with self.subTest(first=order[0][3]):
                    self.assertEqual(len(updater.group_duplicates(rows(order))), 1)
        self.assertEqual(sites(updater.group_duplicates(rows(arrest))), [["Moderator.az"], ["525.az", "Sia.az", "İnterPress"]], "oğurluq qətl deyil")


class CategoryTest(unittest.TestCase):
    """2) Yerli mənbənin başlığında Azərbaycanın və ya onun yerinin adı varsa xəbər Dünya bölməsinə düşmür."""

    def label(self, title, summary="", world=False):
        return updater.label_for(title, summary, "az", None, world)

    def test_the_owners_story_and_the_live_feeds_cases(self):
        self.assertEqual(self.label("Sumqayıtda 34 yaşlı kişinin meyiti tapıldı", "Seymur Vəlibəyli"), "Bölgələr")
        # canlı lent (2026-12-06): yerli mənbə, başlıqda Azərbaycan və ya Bakı — əvvəl Dünya idi
        for title, summary in (("ABŞ politoloqunun Azərbaycanla bağlı bu sözləri...", "Corc Fridman"),
                               ("İran böhranda, Azərbaycan yüksəlişdə: Kimdir yarımölkə? - TƏHLİL", ""),
                               ("Axşam pik saatı: Bakıda 3 küçədə tıxac olub, ən uzunu Moskva prospekti", ""),
                               ("Ukrayna səfiri Azərbaycan xalqına təşəkkür etdi", "")):
            with self.subTest(title=title):
                self.assertNotEqual(self.label(title, summary), "Dünya")
        # Dünya qalır: yer adı yoxdur, mənbənin adıdır, ya da başqa ölkənin Astarasıdır
        for title in ("İran Məkkə Konvensiyasına qoşulur", "Tramp o dəhşətli gündən yazdı", "Trampın yeni şəkli yayıldı",
                      "İranın xarici işlər naziri ABŞ ilə danışıqların bərpası şərtlərini açıqlayıb - Baku TV CANLI", "İranın Astara şəhərində zəlzələ olub"):
            with self.subTest(title=title):
                self.assertEqual(self.label(title), "Dünya")
        self.assertEqual(self.label("Putin Bakıya gəlir", world=True), "Dünya", "xarici mənbənin qaydası dəyişmir")

    def test_place_names_need_a_word_end_or_a_case_ending(self):
        for text in ("BAKIDA yağış", "Sumqayıtdakı ev", "SUMQAYITDA", "Qazaxda", "Astarada", "Şəkinin", "Gəncəli", "Ağdamlılar", "Azərbaycanla",
                     # canlı lent, 2026-12-06 17:45 UTC: Nocomment.az «Azərbaycanlıların əsl kökləri…» Dünyada idi
                     "Azərbaycanlıların əsl kökləri haradan gəlir?", "bakılılara", "sumqayıtlının", "gəncəlilərdən"):
            self.assertTrue(updater.az_yer(text), text)
        for text in ("şəkil", "şəkilli", "şəkillərin", "24 saatlıq", "Qazaxıstanda", "qazaxlar", "Oğuzhan", "Qaxac", "İranın Astara", "Baku TV", "Baku.ws"):
            self.assertFalse(updater.az_yer(text), text)


class ReusedNumberTest(unittest.TestCase):
    """1) Sayt nömrəni başqa xəbərə verəndə sətir yeni xəbərin şəkli və bölməsi ilə qalır; qrupdan alınmış yad şəkil lentin öz şəkli ilə
    əvəzlənir. Sürətli dövrə şəbəkə sorğusu göndərmir."""

    FEEDS = [("Axar.az", "https://axar.az/rss/", "az", None), ("Teleqraf", "https://teleqraf.az/rss/", "az", None)]

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = pathlib.Path(self.tmp.name)
        (root / "data").mkdir()
        cache = root / ".cache"
        names = {"OUT_DIR": root / "data", "OUT_FILE": root / "data" / "news.json", "STATUS_FILE": root / "data" / "status.json",
                 "SOURCES_FILE": root / "data" / "sources.json", "OG_FILE": root / "data" / "og.json", "DATES_FILE": root / "data" / "dates.json",
                 "LATEST_FILE": root / "data" / "latest.json", "LINK_HEALTH_FILE": cache / "link_health.json", "FIRST_FILE": root / "data" / "first.json",
                 "CACHE_DIR": cache, "FEED_CACHE": cache / "feeds.json", "SLOW_FEED_CACHE": cache / "slow.json", "OFFICIAL_CACHE": cache / "official.json",
                 "UNDATED_FILE": cache / "undated.json", "RECENT_FILE": cache / "recent.json", "GNEWS_CACHE": cache / "gnews.json",
                 "GROUPS_FILE": cache / "groups.json", "RELABEL_MARK": cache / "relabeled", "CHRONICLE_FILE": root / "data" / "zugulba.json",
                 "IMG_VERIFY_FILE": cache / "img_verify.json", "IMG_CHECK_FILE": cache / "img_check.json", "NEWS_SITEMAP_FILE": root / "sitemap-news.xml"}
        self.patches = [patch.object(updater, key, value) for key, value in names.items()]
        for item in self.patches:
            item.start()
        self.root = root

    def tearDown(self):
        for item in self.patches:
            item.stop()
        self.tmp.cleanup()

    def item(self, link, title, image=None, description=""):
        # Lentin tarixi nisbidir: dövrə 5 gündən köhnə xəbəri kəsir.
        pub = email.utils.format_datetime(datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=1))
        return {"title": title, "link": link, "description": description, "pubDate": pub, "author": "", "image": image}

    def cycle(self, items):
        fetcher = lambda feed, old=None: {"items": [i for i in items if feed[0].split(".")[0].lower() in i["link"]], "url": feed[1], "at": time.time(), "err": None}
        no_network = AssertionError("sürətli dövrə səhifə soruşmur (qırmızı xətt 1)")
        with patch.object(updater, "FEEDS", self.FEEDS), patch.object(updater, "fetch_feed_fast", fetcher), \
                patch.object(updater, "official_items", lambda: ([], [])), patch.object(updater, "FAST_BUDGET_S", 0.3), \
                patch.object(updater, "_fetch_og", side_effect=no_network), patch.object(updater, "_image_dead", side_effect=no_network):
            return updater.run_fast()

    def news(self):
        return json.loads((self.root / "data" / "news.json").read_text(encoding="utf-8"))["articles"]

    def test_axar_gives_the_number_to_another_story(self):
        tramp = self.item("https://axar.az/news/planet/1155833.html", "Tramp o dəhşətli gündən yazdı", "https://axar.az/media/2026/01/26/tramp-2026.jpg")
        self.cycle([tramp])
        first = self.news()
        self.assertEqual([(a["category"], a["imageUrl"]) for a in first], [("dunya", "https://axar.az/media/2026/01/26/tramp-2026.jpg")])
        sumqayit = self.item("https://axar.az/news/hadise/1155833.html", "Sumqayıtda 34 yaşlı kişinin meyiti tapıldı",
                             "https://axar.az/media/2016/12/17/meyit.jpg", "Seymur Vəlibəyli")
        self.cycle([sumqayit])
        rows = self.news()
        self.assertEqual(len(rows), 1, "eyni nömrə — bir qeyd")
        row = rows[0]
        self.assertEqual((row["id"], row["sourceUrl"]), (first[0]["id"], first[0]["sourceUrl"]), "paylaşılan keçid dəyişmir")
        self.assertEqual(row["title"], "Sumqayıtda 34 yaşlı kişinin meyiti tapıldı")
        self.assertEqual(row["imageUrl"], "https://axar.az/media/2016/12/17/meyit.jpg", "lentin indiki şəkli")
        self.assertEqual(row["category"], "bolgeler", "bölmə yeni başlıqdandır")

    def test_a_new_story_without_a_feed_image_does_not_keep_the_old_photo(self):
        self.cycle([self.item("https://axar.az/news/planet/1155833.html", "Tramp o dəhşətli gündən yazdı", "https://axar.az/media/2026/01/26/tramp-2026.jpg")])
        self.cycle([self.item("https://axar.az/news/hadise/1155833.html", "Sumqayıtda 34 yaşlı kişinin meyiti tapıldı")])
        self.assertFalse(self.news()[0].get("imageUrl"), "başqa xəbərin şəkli qalmır")

    def test_a_retitled_same_story_keeps_its_photo(self):
        photo = "https://axar.az/media/2026/12/06/yangin.jpg"
        self.cycle([self.item("https://axar.az/news/hadise/1155900.html", "Tbilisidə telekanal binasında yanğın başlayıb", photo)])
        self.cycle([self.item("https://axar.az/news/hadise/1155900.html?v=2", "Tbilisidə telekanal binasında yanğın söndürülüb - YENİLƏNİB")])
        row = self.news()[0]
        self.assertIn("söndürülüb", row["title"])
        self.assertEqual(row["imageUrl"], photo)

    def test_a_borrowed_photo_gives_way_to_the_feeds_own_photo(self):
        """Teleqrafın sətrində Tia.az-ın fotosu (tribuna.az) qalmışdı, lent isə öz fotosunu verirdi."""
        when = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=1)).isoformat(timespec="seconds")
        link = "https://teleqraf.az/news/hadise/578758.html"
        borrowed = "https://tribuna.az/public/uploads/2026/12/tia_c5e262306481cbe75f34ced363eebb0d_79g6qzkafr2e8cjm4ysb.jpg"
        same_site = "https://teleqraf.az/storage/2026/12/06/og-sekli.jpg"
        for stored, expected in ((borrowed, "https://teleqraf.az/storage/2026/12/06/img_2247.jpg"), (same_site, same_site)):
            with self.subTest(stored=stored):
                row = {"id": "t" * 16, "source": "Teleqraf", "sourceUrl": link, "title": "Sumqayıtda kişi meyiti tapıldı", "summary": "",
                       "category": "bolgeler", "lang": "az", "publishedAt": when, "imageUrl": stored}
                updater.OUT_FILE.write_text(json.dumps({"articles": [row]}), encoding="utf-8")
                self.cycle([self.item(link, "Sumqayıtda kişi meyiti tapıldı", "https://teleqraf.az/storage/2026/12/06/img_2247.jpg")])
                self.assertEqual(self.news()[0]["imageUrl"], expected)

    def test_the_fast_cycle_applies_the_slow_check_from_a_file(self):
        link = "https://axar.az/news/hadise/1155833.html"
        title = "Sumqayıtda 34 yaşlı kişinin meyiti tapıldı"
        updater.CACHE_DIR.mkdir(parents=True, exist_ok=True)
        updater.IMG_VERIFY_FILE.write_text(json.dumps({link: {"m": updater._chronicle_mark(title), "og": "https://axar.az/media/2016/12/17/meyit.jpg", "at": 1}}),
                                           encoding="utf-8")
        self.cycle([self.item(link, title, "https://axar.az/media/2026/01/26/tramp-2026.jpg", "Seymur Vəlibəyli")])
        self.assertEqual(self.news()[0]["imageUrl"], "https://axar.az/media/2016/12/17/meyit.jpg")


class PageImageCheckTest(unittest.TestCase):
    """Ümumi qoruma: səhifənin og:image-i lentin şəkli ilə ziddiyyətdədirsə səhifəninki üstündür; yoxlama yavaş dövrədədir və keşlənir."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = pathlib.Path(self.tmp.name)
        self.patches = [patch.object(updater, "IMG_VERIFY_FILE", root / "img_verify.json"), patch.object(updater, "OG_FILE", root / "og.json")]
        for item in self.patches:
            item.start()
        self.now = NOW.timestamp()

    def tearDown(self):
        for item in self.patches:
            item.stop()
        self.tmp.cleanup()

    def row(self, source, url, title, image, minutes=10, summary=""):
        return {"source": source, "sourceUrl": url, "title": title, "summary": summary, "imageUrl": image, "lang": "az",
                "publishedAt": (NOW - datetime.timedelta(minutes=minutes)).isoformat()}

    def fixture(self):
        return [
            self.row("Metbuat", "https://metbuat.az/news/1", "Göyçayda tövlədə yanğın baş verdi",
                     "https://metbuat.az/storage/news/2026/12/06/goycayda-tovlede-yangin-bas-verdi-olo1ak_t.webp", 5),
            self.row("Axar.az", "https://axar.az/news/planet/1155833.html", "Sumqayıtda 34 yaşlı kişinin meyiti tapıldı",
                     "https://axar.az/media/2026/01/26/tramp-2026.jpg", 110, "Seymur Vəlibəyli"),
            self.row("BBC Futbol", "https://www.bbc.com/sport/football/articles/x1", "Sportsound with guests", "https://ichef.bbci.co.uk/images/ic/240x135/p0pgfrw8.jpg", 1),
        ]

    PAGES = {"https://axar.az/news/planet/1155833.html": "https://axar.az/media/2016/12/17/meyit.jpg",
             "https://metbuat.az/news/1": "https://metbuat.az/storage/news/2026/12/06/goycayda-tovlede-yangin-bas-verdi-olo1ak_o.webp"}

    def test_the_suspicious_photo_is_checked_first_and_the_page_wins(self):
        rows, asked = self.fixture(), []
        def fetch(url):
            asked.append(url)
            return self.PAGES.get(url, "")
        self.assertTrue(updater.image_suspect(rows[1]), "fayl adında Tramp, başlıqda yox")
        self.assertFalse(updater.image_suspect(rows[0]))
        self.assertFalse(updater.image_suspect(dict(rows[1], title="Tramp o dəhşətli gündən yazdı")))
        changed = updater.verify_images(rows, now=self.now, limit=1, fetch=fetch)
        self.assertEqual(asked, ["https://axar.az/news/planet/1155833.html"], "şübhəli şəkil növbədə birincidir (daha köhnə olsa da)")
        self.assertEqual(changed, ["https://axar.az/news/planet/1155833.html"])
        updater.verify_images(rows, now=self.now, fetch=fetch)
        self.assertNotIn("https://www.bbc.com/sport/football/articles/x1", asked, "xarici mənbənin og:image-i paylaşım kartıdır: yoxlanmır")
        self.assertEqual(asked.count("https://axar.az/news/planet/1155833.html"), 1, "hər başlıq bir dəfə")
        self.assertEqual(updater.apply_verified_images(rows), 1)
        self.assertEqual(rows[1]["imageUrl"], "https://axar.az/media/2016/12/17/meyit.jpg")
        self.assertTrue(rows[0]["imageUrl"].endswith("_t.webp"), "eyni fotonun başqa ölçüsü dəyişdirilmir")

    def test_a_new_title_is_checked_again_and_an_old_answer_is_not_applied(self):
        rows, asked = self.fixture(), []
        fetch = lambda url: asked.append(url) or self.PAGES.get(url, "")
        updater.verify_images(rows, now=self.now, fetch=fetch)
        rows[1]["title"] = "Sumqayıtda kişi meyiti tapıldı - YENİLƏNİB"
        self.assertEqual(updater.apply_verified_images(rows), 0, "cavab köhnə başlığındır")
        updater.verify_images(rows, now=self.now, fetch=fetch)
        self.assertEqual(asked.count("https://axar.az/news/planet/1155833.html"), 2)

    def test_network_errors_wait_and_site_logos_are_not_photos(self):
        rows, asked = self.fixture(), []
        def down(url):
            asked.append(url)
            return None
        updater.verify_images(rows, now=self.now, fetch=down)
        updater.verify_images(rows, now=self.now + 60, fetch=down)
        self.assertEqual(len(asked), 2, "şəbəkə xətası: 15 dəqiqə gözləyir")
        updater.verify_images(rows, now=self.now + updater.IMG_VERIFY_RETRY_S + 1, fetch=lambda url: "https://axar.az/assets/images/logo.png")
        self.assertEqual(updater.apply_verified_images(rows), 0, "saytın loqosu xəbərin şəkli deyil")

    def test_old_stories_are_not_checked(self):
        old = self.row("Axar.az", "https://axar.az/news/1", "Köhnə xəbər", "https://axar.az/media/a.jpg", minutes=7 * 60)
        self.assertEqual(updater.verify_images([old], now=self.now, fetch=lambda url: self.fail("köhnə xəbər soruşulmur")), [])

    def test_same_photo_in_another_size_or_folder(self):
        same = [("https://metbuat.az/storage/news/2026/12/06/a-tppbrf_t.webp", "https://metbuat.az/storage/news/2026/12/06/a-tppbrf_o.webp"),
                ("https://bizim.media/file/articles/2026/12/06/1796566380_photo_5235913327282692861_y.jpg",
                 "https://bizim.media/photo/1200x675/2026/12/06/1796566380_photo_5235913327282692861_y.jpg"),
                ("https://olke.az/file/articles/2026/12/06/1796568759_iw8mgusmlzfzp8wpru3fsymulc6dhe5kjmmnxzrv_1200.jpg",
                 "https://olke.az/photo/1200x630/2026/12/06/1796568759_iw8mgusmlzfzp8wpru3fsymulc6dhe5kjmmnxzrv_1200.jpg"),
                ("https://nocomment.az/og-image.jpg?src=%2Fcdn%2Fposts%2Fuploads%2Fc5ed557f9edbd1484f01e57f58ea9b95-1796573799418543045.jpg&ratio=16x9",
                 "https://nocomment.az/og-image.jpg?src=%2Fcdn%2Fposts%2Fuploads%2Fc5ed557f9edbd1484f01e57f58ea9b95-1796573799418543045.jpg&ratio=1.91x1&v=2"),
                ("https://im.haberturk.com/l/2026/12/06/ver1796574898/3932776/jpg/1920x1080", "https://im.haberturk.com/l/2026/12/06/ver1796574898/3932776/jpg/1200x628")]
        for a, b in same:
            self.assertTrue(updater._same_photo(a, b), a)
        for a, b in (("https://axar.az/media/2026/01/26/tramp-2026.jpg", "https://axar.az/media/2016/12/17/meyit.jpg"),
                     ("https://teleqraf.az/storage/2026/12/06/img_2243.jpg", "https://teleqraf.az/storage/2026/12/06/img-20261206-wa0089.jpg")):
            self.assertFalse(updater._same_photo(a, b), a)

    def test_the_check_runs_in_the_slow_cycle_only(self):
        self.assertIn("verify_images", inspect.getsource(updater.slow_cycle))
        main = inspect.getsource(updater.main)
        self.assertIn("apply_verified_images(articles)", main)
        self.assertNotIn("verify_images(articles", main.replace("apply_verified_images(articles", ""), "sürətli dövrə yalnız faylı oxuyur")


if __name__ == "__main__":
    unittest.main()
