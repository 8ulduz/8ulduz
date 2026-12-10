"""Zuğulba yalnız müsbət sübutla (sahib, 2026-11-29: «bu problem bir daha olmasın! Zuğulbaya yad xəbər düşməsin!»).

Bakupost-un «Nazir bu xəbəri prezidentə ağlayaraq çatdırdı» xəbəri (Türkiyə Prezidenti, xülasə başlığın təkrarı) Zuğulbada idi: başlıqdakı
ölkəsiz «prezident» sözü kifayət sayılırdı. Canlı lentdəki 74 qeyddən 5-i, son 7 günün arxivindəki 271 qeyddən 11-i yad idi.

Qayda: başlıqda ad yoxdursa xəbər Zuğulbaya yalnız sübutla düşür — xülasədə, (yavaş dövrədə oxunan) səhifənin girişində və ya eyni
hadisənin kartında. Mətndə birinci rəhbər başqasıdırsa heç vaxt. Sürətli dövrə səhifə soruşmur: yalnız data/zugulba.json-u oxuyur
(tests/test_red_lines.py FastCycleTest). Buradakı səhifələr real saytların quruluşundandır (Publika.az, Bakupost, bizim.media, Ordu.az)."""
import contextlib
import datetime
import importlib.util
import io
import json
import os
import pathlib
import re
import shutil
import subprocess
import tempfile
import textwrap
import unittest
from unittest.mock import patch

import updater

ROOT = pathlib.Path(__file__).resolve().parent.parent
WORKFLOW = (ROOT / ".github" / "workflows" / "zugulba-yoxla.yml").read_text(encoding="utf-8")
WATCHDOG = (ROOT / ".github" / "workflows" / "watchdog.yml").read_text(encoding="utf-8")
START = "Zuğulba gözətçisini başlat (6 saatda bir)"
NOW = datetime.datetime(2026, 11, 29, 12, 0, tzinfo=datetime.timezone.utc)

spec = importlib.util.spec_from_file_location("zugulba_yoxla", ROOT / ".github" / "scripts" / "zugulba_yoxla.py")
yoxla = importlib.util.module_from_spec(spec)
spec.loader.exec_module(yoxla)

OURS = "Azərbaycan Prezidenti İlham Əliyev bu gün Monteneqronun Baş nazirinin rəhbərlik etdiyi nümayəndə heyətini qəbul edib."
THEIRS = "Monteneqro Prezidenti Yakov Milatoviç 2027-ci ildə Azərbaycana səfər etməyi planlaşdırdığını təsdiqləyib."


def row(url, title, summary="", category="siyaset", source="Qafqazinfo", **extra):
    return {"id": url[-6:], "title": title, "summary": summary, "category": category, "source": source, "sourceUrl": url, "lang": "az",
            "publishedAt": "2026-11-29T08:00:00+00:00", **extra}


def page(title, paras, og_url=None, og_title=None, about=None, before="", after=""):
    meta = "".join(f'<meta property="{k}" content="{v}" />' for k, v in (("og:url", og_url), ("og:title", og_title), ("og:description", about)) if v)
    body = "".join(f"<p>{p}</p>" for p in paras)
    return f"<html><head>{meta}</head><body><h1>Sayt</h1>{before}<article><h1>{title}</h1>{body}</article>{after}</body></html>"


class VerdictTest(unittest.TestCase):
    def test_our_president_named_first_is_proof(self):
        for text in (OURS, "Prezident İlham Əliyev sərəncam imzalayıb.", "İlham Əliyev Fransa nümayəndələrini salamlayıb",
                     "Əhməd Vəliyev ordenlə təltif edilib. “Qafqazinfo” xəbər verir ki, bununla bağlı Prezident İlham Əliyev Sərəncam imzalayıb.",
                     "Azərbaycan Respublikasının Prezidenti İlham Əliyev Mavritaniya İslam Respublikasının Prezidentinə təbrik məktubu ünvanlayıb.",
                     "Azərbaycan Respublikası Prezidenti Administrasiyasının Vətəndaş Qəbulu Mərkəzində qəbul cədvəli açıqlanıb.",
                     "Müzəffər Ali Baş Komandan İlham Əliyevin rəhbərliyi ilə", "Birinci vitse-prezident Mehriban Əliyeva sərgidə olub",
                     "Sahibkar Prezident İlham Əliyev, Vitse-prezident, Heydər Əliyev Fondunun prezidenti Mehriban Əliyevaya məktub ünvanlayıb."):
            self.assertEqual(updater.chronicle_verdict(text), 1, text)

    def test_another_leader_first_is_never_proof(self):
        for text in (THEIRS, THEIRS + " O, Prezident İlham Əliyevin dəvəti ilə gələcək.",
                     "Türkiyə Prezidenti Rəcəb Tayyib Ərdoğan əraziyə gedib. Azərbaycan Prezidenti İlham Əliyev başsağlığı verib.",
                     "Tokayev noyabrın 30-da Bakıya gələcək. Bu barədə Azərbaycan Prezidenti İlham Əliyevin köməkçisi bildirib.",
                     "ABŞ Vitse-prezidenti Ceyms Devid Vens hərbçilərə yemək paylayıb.",
                     "Monteneqro Prezidenti İlham Əliyevlə görüşüb",   # «X Prezidenti» başqasının prezidentidir
                     "Bununla bağlı Prezident İlha…",                   # kəsilmiş ad sübut deyil
                     "Dövlət başçısının sərəncamı ilə təltif edilib."):
            self.assertEqual(updater.chronicle_verdict(text), -1, text)

    def test_text_without_any_leader_says_nothing(self):
        for text in ("", None, "Yakov Milatoviç", "Türkiyədə itkin düşən 10 qız uşağı xilas edilib."):
            self.assertEqual(updater.chronicle_verdict(text), 0, text)

    def test_only_a_name_or_azerbaijan_in_the_headline_is_proof_by_itself(self):
        named = ("İlham Əliyev Estoniyanın xarici işlər nazirini qəbul edib", "Azərbaycan Prezidenti təbrik məktubu ünvanlayıb",
                 "Azərbaycan lideri Mavritaniya Prezidentinə təbrik məktubu ünvanlayıb", "Müzəffər Ali Baş Komandan İlham Əliyevin Kəlbəcərə səfərləri",
                 "Birinci xanım Bakıda sərgi ilə tanış olub")
        unnamed = ("Prezident qəbul keçirdi", "Ulu Öndərin inamı, Ali Baş Komandanın Zəfəri", "Ermənistanda Ali Baş Komandan həmişə Baş nazir olacaq",
                   "Rusiya Prezident Aparatının rəhbəri açıqlama yayıb", "Sarvan Cəfərov Prezident Administrasiyasında vəzifəyə təyin edildi",
                   "Vitse-prezident ailəsi ilə hərbçilərə yemək payladı", "Görülən işlər ölkə başçısının tapşırığı ilə həyata keçirilir")
        for title in named:
            self.assertTrue(updater.chronicle_named(updater.norm_az(title)), title)
            self.assertFalse(updater.chronicle_candidate(row("https://q/1", title)), title)
        for title in unnamed:
            self.assertFalse(updater.chronicle_named(updater.norm_az(title)), title)
            self.assertNotEqual(updater.label_for(title, "", "az"), "Prezident", title)

    def test_only_local_azerbaijani_rows_are_candidates(self):
        title = "Prezident qəbul keçirdi"
        self.assertTrue(updater.chronicle_candidate(row("https://q/1", title)))
        self.assertFalse(updater.chronicle_candidate(row("https://q/1", title, source="Prezident.az")), "rəsmi səhifə həmişə Zuğulbadadır")
        self.assertFalse(updater.chronicle_candidate(row("https://q/1", title, source=sorted(updater.WORLD_SOURCES)[0])), "xarici mənbə heç vaxt")
        self.assertFalse(updater.chronicle_candidate(row("https://q/1", title, lang="ru")))
        self.assertFalse(updater.chronicle_candidate(row("https://q/1", "Bakıda yeni məktəb açıldı")))

    def test_a_post_without_proof_is_not_attributed_to_our_president(self):
        self.assertEqual(updater.social_author("Prezident paylaşım edib")[0], "prezident")
        self.assertIsNone(updater.social_author("Prezident paylaşım edib", proven=False), "sübutsuz başlıq kiminsə adına yazılmır")
        self.assertEqual(updater.social_author("Prezident İlham Əliyev paylaşım edib", proven=False)[0], "prezident", "ad varsa həmişə")
        self.assertEqual(updater.social_author("Mehriban Əliyeva paylaşım edib", proven=False)[0], "birinci-xanim")


class PageLeadTest(unittest.TestCase):
    URL = "https://qafqazinfo.az/news/detail/prezident-qebul-kecirdi-1"
    TITLE = "Prezident qəbul keçirdi"

    def lead(self, html_text, url=None, title=None):
        return updater.page_lead(html_text, url or self.URL, title or self.TITLE)

    def test_the_first_two_paragraphs_under_the_headline(self):
        text = self.lead(page(self.TITLE, [OURS, "“Qafqazinfo” xəbər verir ki, görüşdə əməkdaşlıq müzakirə olunub və bir sıra sənədlər imzalanıb.",
                                           "Üçüncü abzas artıq giriş deyil və burada başqa bir Prezident haqqında yazıla bilər."]))
        self.assertTrue(text.startswith(OURS))
        self.assertIn("əməkdaşlıq müzakirə olunub", text)
        self.assertNotIn("Üçüncü abzas", text)
        self.assertEqual(updater.chronicle_verdict(text), 1)

    def test_paragraphs_of_the_next_story_on_the_same_page_are_not_read(self):
        """Publika.az xəbərin altına daha üç xəbər düzür (hərəsi öz <h1>-i ilə); «Prezident qərar imzaladı» səhifəsində ilk uzun abzas
        «…Prezident Rəcəb Tayyib Ərdoğan əraziyə gedib» idi."""
        other = "<h1>Marmarisdə vəziyyət gərginləşdi, Ərdoğan əraziyə getdi</h1><p>Türkiyənin Muğla əyalətində yanğın genişlənib, Prezident Rəcəb Tayyib Ərdoğan əraziyə gedib.</p>"
        text = self.lead(page(self.TITLE, ["Qısa."], after=other))
        self.assertNotIn("Ərdoğan", text)
        ours = self.lead(page(self.TITLE, [OURS], after=other))
        self.assertEqual(updater.chronicle_verdict(ours), 1)
        # əvvəlki xəbərin abzasları da yox: oxu yalnız öz başlığının altından başlayır
        before = "<h1>Başqa xəbər</h1><p>Prezident İlham Əliyev sərəncam imzalayıb və bu abzas başqa xəbərə aiddir, bizim xəbərə yox.</p>"
        self.assertEqual(self.lead(page(self.TITLE, [THEIRS], before=before)), THEIRS)

    def test_a_page_that_is_now_another_story_gives_nothing(self):
        """bizim.media «Sarvan Cəfərov Prezident Administrasiyasında…» keçidində indi futbol xəbəri açılır (eyni nömrə, başqa yazı)."""
        moved = page("Misli Premyer Liqasında 13-cü turun hakimləri açıqlandı", ["Prezident İlham Əliyev futbolçuları təbrik edib, hakim təyinatları isə açıqlanıb."],
                     og_url="https://qafqazinfo.az/news/detail/misli-premyer-liqasinda-2", og_title="Misli Premyer Liqasında 13-cü turun hakimləri açıqlandı")
        self.assertEqual(self.lead(moved), "")

    def test_a_retitled_story_at_the_same_address_is_still_the_story(self):
        """Publika.az «Prezident qərar imzaladı» başlığını sonradan «Prezident qanuna dəyişiklik etdi: …» etdi; ünvan eynidir."""
        new_title = "Prezident qanuna dəyişiklik etdi: Ehtiyatda olan hərbçilərlə bağlı YENİ QAYDA"
        text = self.lead(page(new_title, ["Publika.az xəbər verir ki, Prezident İlham Əliyev qanuna edilmiş dəyişikliyi imzalayıb."], og_url=self.URL + "/", og_title=new_title))
        self.assertEqual(updater.chronicle_verdict(text), 1)
        self.assertEqual(self.lead(page(new_title, [OURS], og_title=new_title)), "", "ünvan da, başlıq da uyğun deyil")

    def test_side_column_headlines_are_not_the_lead(self):
        """Ordu.az və Səs qəzetində <p> içində yan sütunun başlıqları var: keçiddən ibarət, qısa və ya mətndən uzaq abzas giriş deyil."""
        link = '<p><a href="/x">Prezident İlham Əliyev Mavritaniyanın dövlət başçısına təbrik məktubu ünvanladı</a></p>'
        html_text = page(self.TITLE, [], after=link)
        self.assertEqual(self.lead(html_text), "")
        far = "<div>" + "x" * (updater.CHRONICLE_LEAD_REACH + 10) + "</div><p>Prezident İlham Əliyev sərəncam imzalayıb və bu mətn səhifənin lap aşağısındadır.</p>"
        self.assertEqual(self.lead(f"<html><body><h1>{self.TITLE}</h1>{far}</body></html>"), "")
        gap = "<div>" + "x" * (updater.CHRONICLE_LEAD_GAP + 10) + "</div><p>Prezident İlham Əliyev başqa bir xəbərdə sərəncam imzalayıb, bu isə yan sütundur.</p>"
        text = self.lead(f"<html><body><h1>{self.TITLE}</h1><p>{THEIRS}</p>{gap}</body></html>")
        self.assertEqual(text, THEIRS)

    def test_the_description_continues_a_short_first_paragraph(self):
        """Bakupost mətnin yalnız ilk cümləsini <p>-yə qoyur, davamı təsvirdədir; Qafqazinfo-nun təsviri abzasların kəsilmiş təkrarıdır."""
        first = "Asif Yunis oğlu Əsgərov “Şöhrət” ordeni ilə təltif edilib."
        about = first + "“Bakupost” xəbər verir ki, bu barədə Prezident İlham Əliyev sərəncam imzalayıb."
        self.assertEqual(updater.chronicle_verdict(self.lead(page(self.TITLE, [first], about=about))), 1)
        cut = "Əhməd Vəliyev “Vətənə xidmətə görə” ordeni ilə təltif edilib. “Qafqazinfo” xəbər verir ki, bununla bağlı Prezident İl"
        full = ["Əhməd Vəliyev “Vətənə xidmətə görə” ordeni ilə təltif edilib.", "“Qafqazinfo” xəbər verir ki, bununla bağlı Prezident İlham Əliyev Sərəncam imzalayıb."]
        text = self.lead(page(self.TITLE, full, about=cut))
        self.assertNotIn("Prezident İl ", text + " ")
        self.assertEqual(updater.chronicle_verdict(text), 1)
        # abzas yoxdursa təsvir oxunur; başlığın təkrarı olan təsvir heç nə demir
        only = f'<html><head><meta property="og:title" content="{self.TITLE}"><meta property="og:description" content="{OURS}"></head><body></body></html>'
        self.assertEqual(self.lead(only), OURS)
        same = f'<html><head><meta property="og:title" content="{self.TITLE}"><meta property="og:description" content="{self.TITLE}"></head><body></body></html>'
        self.assertEqual(self.lead(same), "")
        self.assertEqual(self.lead(""), "")

    def test_the_real_leak_reads_as_someone_elses_president(self):
        """2026-11-28, Bakupost: xülasə başlığın təkrarı, mətn Türkiyədəndir."""
        title = "Nazir bu xəbəri prezidentə ağlayaraq çatdırdı"
        paras = ["Türkiyədə ekskursiyadan qayıdarkən itkin düşən 10 qız uşağı və onları müşayiət edən 3 nəfər xilas edilib.",
                 "Türkiyənin ailə və sosial xidmətlər naziri Mahinur Özdemir Göktaş xəbəri Türkiyə Prezidenti Rəcəb Tayyib Ərdoğana çatdırıb."]
        text = updater.page_lead(page(title, paras, og_title=title), "https://www.bakupost.az/nazir-bu-xeberi-prezidente-aglayaraq-catdirdi", title)
        self.assertEqual(updater.chronicle_verdict(text), -1)


class SlowCycleTest(unittest.TestCase):
    """update_chronicle_proofs: xülasə → səhifə → qrup; səhifə bir dəfə oxunur, cavab növbəti işə qalır."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        root = pathlib.Path(self.tmp.name)
        (root / "data").mkdir()
        names = {"OUT_DIR": root / "data", "OUT_FILE": root / "data" / "news.json", "CACHE_DIR": root / ".cache",
                 "GROUPS_FILE": root / ".cache" / "groups.json", "CHRONICLE_FILE": root / "data" / "zugulba.json"}
        for key, value in names.items():
            item = patch.object(updater, key, value)
            item.start()
            self.addCleanup(item.stop)
        self.root, self.asked = root, []

    def feed(self, rows, groups=None):
        (self.root / "data" / "news.json").write_text(json.dumps({"articles": rows}, ensure_ascii=False), encoding="utf-8")
        if groups is not None:
            (self.root / ".cache").mkdir(exist_ok=True)
            (self.root / ".cache" / "groups.json").write_text(json.dumps(groups, ensure_ascii=False), encoding="utf-8")

    def run_step(self, pages, now=NOW):
        def read(a):
            self.asked.append(a["sourceUrl"])
            return pages.get(a["sourceUrl"])
        return updater.update_chronicle_proofs(now, read)

    def saved(self):
        return json.loads((self.root / "data" / "zugulba.json").read_text(encoding="utf-8"))

    def test_summary_page_and_group_in_that_order(self):
        named = {"title": "İlham Əliyev Monteneqronun Baş nazirini qəbul edib", "source": "Prezident.az", "sourceUrl": "https://president.az/1", "lang": "az"}
        self.feed([
            row("https://a/xulase", "Prezident sərəncam imzaladı", "Bununla bağlı Prezident İlham Əliyev sərəncam imzalayıb."),
            row("https://a/metn", "Prezident qəbul keçirdi"),
            row("https://a/yad", "Təsdiqləndi, prezident Azərbaycana gələcək", "Yakov Milatoviç", category="prezident", alts=[named]),
            row("https://a/qrup", "Prezident onu qəbul etdi", alts=[named]),
            row("https://a/yox", "Zahid Oruc: “Prezidentin növbəti əmlak amnistiyası qərarını alqışlayırıq”"),
            row("https://a/tekrar", "Nazir bu xəbəri prezidentə ağlayaraq çatdırdı", "Nazir bu xəbəri prezidentə ağlayaraq çatdırdı", category="prezident"),
            row("https://a/adli", "İlham Əliyev qonağı qəbul edib", category="prezident"),
            row("https://a/adi", "Bakıda yeni məktəb açıldı"),
        ])
        # Bir axın: sıra (əvvəl Zuğulbadakılar) yoxlanır. Bir neçə axında ikinci axın gecikəndə birinci növbəti səhifəni ondan əvvəl soruşurdu —
        # test ağır yükdə təsadüfən düşürdü (2026-12-10: ['yad', 'metn']).
        with patch.object(updater, "CHRONICLE_THREADS", 1):
            asked = self.run_step({"https://a/metn": 1, "https://a/yad": -1, "https://a/qrup": 0, "https://a/yox": 0, "https://a/tekrar": 0})
        self.assertEqual(asked, 5)
        self.assertNotIn("https://a/xulase", self.asked, "xülasə sübutdursa səhifə soruşulmur")
        self.assertEqual(self.asked[:2], ["https://a/yad", "https://a/tekrar"], "əvvəl hazırda Zuğulbada olanlar: yad xəbər tez çıxsın")
        got = {u.rsplit("/", 1)[1]: (e["ok"], e["by"]) for u, e in self.saved().items()}
        self.assertEqual(got, {"xulase": (1, "xülasə"), "metn": (1, "mətn"), "yad": (0, "başqa"), "qrup": (1, "qrup"), "yox": (0, "yox"), "tekrar": (0, "yox")})
        self.assertEqual(updater.load_chronicle_proofs()["https://a/yad"][1], False, "səhifədə birinci rəhbər başqasıdır: kartdakı adlı mənbə kömək etmir")

    def test_the_group_file_of_the_slow_cycle_is_preferred_and_a_doubtful_summary_blocks_it(self):
        named = [{"title": "İlham Əliyev Estoniyanın xarici işlər nazirini qəbul edib", "source": "Report", "sourceUrl": "https://r/1", "lang": "az"}]
        self.feed([row("https://a/1", "Prezident Marqus Tsaxnanı qəbul etdi"), row("https://a/2", "Prezident onu qəbul etdi", "Dövlət başçısı qonağı salamlayıb.")],
                  groups={"https://a/1": named, "https://a/2": named})
        self.run_step({"https://a/1": 0, "https://a/2": 0})
        self.assertEqual(self.saved()["https://a/1"]["by"], "qrup")
        self.assertEqual(self.saved()["https://a/2"]["ok"], 0, "xülasədə adsız rəhbər var: şübhə, qrup kömək etmir")
        foreign = [{"title": "Milatoviç Bakıya gələcək", "source": "Report", "sourceUrl": "https://r/2", "lang": "az"},
                   {"title": "Monteneqro Prezidenti İlham Əliyevin dəvətini qəbul edib", "source": "APA", "sourceUrl": "https://r/3", "lang": "az"}]
        self.assertFalse(updater.chronicle_group_proof(foreign), "kartdakı başlıqda birinci rəhbər başqasıdır")
        self.assertTrue(updater.chronicle_group_proof(named))

    def test_a_page_is_read_once_and_the_answer_survives_the_job(self):
        self.feed([row("https://a/1", "Prezident qəbul keçirdi"), row("https://a/2", "Təsdiqləndi, prezident Azərbaycana gələcək")])
        self.assertEqual(self.run_step({"https://a/1": 1, "https://a/2": -1}), 2)
        before = (self.root / "data" / "zugulba.json").stat().st_mtime_ns
        self.asked.clear()
        self.assertEqual(self.run_step({}), 0)
        self.assertEqual(self.asked, [], "cavab yaddaşdadır")
        self.assertEqual((self.root / "data" / "zugulba.json").stat().st_mtime_ns, before, "dəyişməyən fayl yenidən yazılmır (main-ə boş dəyişiklik getmir)")
        self.assertEqual(updater.CHRONICLE_FILE.parent, updater.OUT_DIR, "data/-dadır: .cache işlə birgə itir")
        # başlıq dəyişibsə səhifə yenidən oxunur; lentdən çıxan xəbər yaddaşdan da çıxır
        self.feed([row("https://a/1", "Prezident Marqus Tsaxnanı qəbul etdi")])
        self.assertEqual(self.run_step({"https://a/1": 1}), 1)
        self.assertEqual(list(self.saved()), ["https://a/1"])

    def test_an_unreadable_page_is_undecided_once_and_then_counts_as_no_proof(self):
        self.feed([row("https://a/1", "Prezident qəbul keçirdi", category="prezident")])
        self.run_step({})
        self.assertEqual(self.saved()["https://a/1"]["by"], "oxunmadı")
        self.assertEqual(updater.load_chronicle_proofs(), {}, "bir şəbəkə xətası xəbəri bölmədən-bölməyə atmır")
        self.asked.clear()
        self.run_step({}, NOW + datetime.timedelta(minutes=10))
        self.assertEqual(self.asked, [], "yarım saat keçməyib")
        self.run_step({}, NOW + datetime.timedelta(minutes=31))
        self.assertEqual(self.asked, ["https://a/1"])
        self.assertEqual(updater.load_chronicle_proofs()["https://a/1"][1], False, "iki dəfə oxunmadı: şübhə varsa Zuğulbaya düşmür")
        self.run_step({"https://a/1": 1}, NOW + datetime.timedelta(minutes=62))
        self.assertEqual(updater.load_chronicle_proofs()["https://a/1"][1], True, "səhifə açılanda sübut tapılır")

    def test_one_cycle_reads_a_bounded_number_of_pages(self):
        rows = [row(f"https://a/{i}", f"Prezident {i} nömrəli qərarı imzaladı") for i in range(updater.CHRONICLE_BATCH + 5)]
        self.feed(rows)
        self.assertEqual(self.run_step({a["sourceUrl"]: 1 for a in rows}), updater.CHRONICLE_BATCH)
        self.assertEqual(len(self.saved()), updater.CHRONICLE_BATCH, "növbədə qalanın qərarı hələ yoxdur")
        self.assertEqual(self.run_step({a["sourceUrl"]: 1 for a in rows}), 5)
        self.assertLessEqual(updater.CHRONICLE_BATCH * updater.CHRONICLE_TIMEOUT / updater.CHRONICLE_THREADS, 30, "ən pis halda yavaş dövrəni yarım dəqiqədən çox saxlamır")

    def test_the_page_reader_never_follows_an_unsafe_address_and_treats_errors_as_unread(self):
        self.assertEqual(updater._chronicle_page(row("http://127.0.0.1/x", "Prezident qəbul keçirdi")), 0)
        with patch.object(updater.urllib.request, "urlopen", side_effect=OSError("şəbəkə")):
            self.assertIsNone(updater._chronicle_page(row("https://qafqazinfo.az/1", "Prezident qəbul keçirdi")))

        class Reply:
            headers = {"Content-Type": "text/html; charset=utf-8"}
            def __enter__(self): return self
            def __exit__(self, *a): return False
            def read(self, n): return page("Prezident qəbul keçirdi", [OURS]).encode("utf-8")
        with patch.object(updater.urllib.request, "urlopen", return_value=Reply()):
            self.assertEqual(updater._chronicle_page(row("https://qafqazinfo.az/1", "Prezident qəbul keçirdi")), 1)
            with patch.object(updater, "page_lead", side_effect=RecursionError("gözlənilməz səhifə")):
                self.assertIsNone(updater._chronicle_page(row("https://qafqazinfo.az/1", "Prezident qəbul keçirdi")), "bir səhifə bütün addımı dayandırmır")


class StoryPageTest(unittest.TestCase):
    """Artıq yazılmış xeber/<id>/ səhifəsi «Zuğulba Xronikası» başlığı altında qalmır: bölmə dəyişəndə səhifə də yenidən yazılır."""

    def story(self, sid, title, summary="", category="prezident", source="Axar.az", alts=(), host="axar.az"):
        at = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=3)).isoformat()
        return {"id": sid * 16, "title": title, "summary": summary, "category": category, "source": source, "sourceUrl": f"https://{host}/news/{sid}",
                "publishedAt": at, "lang": "az", "alts": list(alts)}

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        item = patch.object(updater, "STORY_DIR", pathlib.Path(self.tmp.name) / "xeber")
        item.start()
        self.addCleanup(item.stop)

    def page_of(self, sid):
        return (updater.STORY_DIR / (sid * 16) / "index.html").read_text(encoding="utf-8")

    def test_a_page_follows_its_story_out_of_the_chronicle(self):
        foreign = self.story("a", "Təsdiqləndi, prezident Azərbaycana gələcək", "Yakov Milatoviç")
        ours = self.story("b", "İlham Əliyev qonağı qəbul edib")
        updater.write_story_pages([foreign, ours])
        self.assertIn("bolme/prezident/", self.page_of("a"), "köhnə qayda ilə yazılmış səhifə")
        before = (updater.STORY_DIR / ("b" * 16) / "index.html").stat().st_mtime_ns
        index = updater.write_story_pages([dict(foreign, category="gundem"), ours])   # yavaş dövrənin qərarından sonra lentdəki bölmə
        self.assertEqual(index["a" * 16][2], "gundem")
        self.assertNotIn("bolme/prezident/", self.page_of("a"))
        self.assertIn("bolme/gundem/", self.page_of("a"), "tək mənbəli olsa da səhifə yenidən yazılır")
        self.assertEqual((updater.STORY_DIR / ("b" * 16) / "index.html").stat().st_mtime_ns, before, "bölməsi dəyişməyən səhifəyə toxunulmur")
        again = (updater.STORY_DIR / ("a" * 16) / "index.html").stat().st_mtime_ns
        updater.write_story_pages([dict(foreign, category="gundem"), ours])
        self.assertEqual((updater.STORY_DIR / ("a" * 16) / "index.html").stat().st_mtime_ns, again, "bir dəfə yazılır")

    def test_an_unproven_page_that_already_left_the_feed_is_refiled_too(self):
        """2026-11-23-ün yad qeydləri (NVIDIA, Gürcüstan Prezidenti) canlı lentdən çıxıb, səhifələri isə 30 gün qalır."""
        named = [{"title": "İlham Əliyev Estoniyanın xarici işlər nazirini qəbul edib", "source": "Report", "sourceUrl": "https://report.az/1", "lang": "az"}]
        rows = [self.story("c", "NVIDIA Censen Huanı yenidən prezident vəzifəsinə qaytarıb"),
                self.story("d", "Prezident sərəncam imzaladı", "Bununla bağlı Prezident İlham Əliyev sərəncam imzalayıb."),
                self.story("e", "Prezident Marqus Tsaxnanı qəbul etdi", alts=named),
                self.story("f", "İlham Əliyev qonağı qəbul edib"),
                self.story("9", "Sənədlər imzalanıb", source="Prezident.az", host="president.az")]
        self.assertEqual(sorted(updater.write_story_pages(rows)), sorted(a["id"] for a in rows), "hər birinin səhifəsi yazılıb")
        index = updater.write_story_pages([])   # lentdə yoxdurlar: səhifənin öz sətri yenidən yoxlanır (şəbəkə sorğusu yoxdur)
        self.assertNotEqual(index["c" * 16][2], "prezident")
        self.assertNotIn("bolme/prezident/", self.page_of("c"))
        for sid, why in (("d", "xülasədə ad"), ("e", "kartda adlı mənbə"), ("f", "başlıqda ad"), ("9", "rəsmi səhifə")):
            self.assertEqual(index[sid * 16][2], "prezident", why)
            self.assertIn("bolme/prezident/", self.page_of(sid), why)
        # lentdəki sətrin qərarı yavaş dövrədədir: səhifənin öz sətrindən bölmə dəyişdirilmir
        undecided = self.story("0", "Prezident qəbul keçirdi")
        updater.write_story_pages([undecided])
        self.assertEqual(updater.write_story_pages([undecided])["0" * 16][2], "prezident")


class WatcherTest(unittest.TestCase):
    """Gözətçi (zugulba_yoxla.py): yaddaşa güvənmir, hər adsız qeydin səhifəsini yenidən oxuyur."""

    def test_only_rows_without_strong_proof_are_listed(self):
        named = [{"title": "İlham Əliyev Estoniyanın xarici işlər nazirini qəbul edib", "source": "Report", "sourceUrl": "https://r/1", "lang": "az"}]
        rows = [
            row("https://a/resmi", "Sənədlər imzalanıb", category="prezident", source="Prezident.az"),
            row("https://a/adli", "İlham Əliyev qonağı qəbul edib", category="prezident"),
            row("https://a/xulase", "Prezident sərəncam imzaladı", "Prezident İlham Əliyev sərəncam imzalayıb.", category="prezident"),
            row("https://a/metn", "Prezident qəbul keçirdi", category="prezident"),
            row("https://a/qrup", "Prezident onu qəbul etdi", category="prezident", alts=named),
            row("https://a/yad", "Nazir bu xəbəri prezidentə ağlayaraq çatdırdı", "Nazir bu xəbəri prezidentə ağlayaraq çatdırdı", category="prezident", source="Bakupost"),
            row("https://a/ziddiyyet", "Prezident gəlir", "Prezident İlham Əliyev səfərə gedir.", category="prezident"),
            row("https://a/sozsuz", "Bakıda yeni məktəb açıldı", category="prezident"),
            row("https://a/xarici", "President signs a decree", category="prezident", source=sorted(updater.WORLD_SOURCES)[0], lang="en"),
            row("https://a/basqa-bolme", "Prezident vəzifəsini tərk elədi", category="idman"),
        ]
        pages = {"https://a/metn": 1, "https://a/qrup": 0, "https://a/yad": 0, "https://a/ziddiyyet": -1, "https://a/xulase": 1}
        total, flagged = yoxla.audit(rows, read=lambda a: pages.get(a["sourceUrl"]))
        self.assertEqual(total, 9, "yalnız Zuğulbadakı qeydlər")
        self.assertEqual([a["sourceUrl"].rsplit("/", 1)[1] for a in flagged], ["yad", "ziddiyyet", "sozsuz", "xarici"])
        text = yoxla.report(total, flagged, "sınaq")
        self.assertIn("9 qeyddən 4-nin", text)
        self.assertIn("[Nazir bu xəbəri prezidentə ağlayaraq çatdırdı](https://a/yad)", text)
        self.assertIn("təmizdir", yoxla.report(5, [], "sınaq"))

    def test_an_unreadable_page_is_tried_twice_and_then_listed(self):
        calls = []
        def read(a):
            calls.append(a["sourceUrl"])
            return None
        total, flagged = yoxla.audit([row("https://a/1", "Prezident qəbul keçirdi", category="prezident")], read=read)
        self.assertEqual(calls, ["https://a/1"] * 2)
        self.assertEqual(flagged[0]["why"], yoxla.WHY["oxunmadı"])

    def test_the_run_reports_the_count_and_fails_only_when_the_feed_is_unreadable(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = pathlib.Path(tmp)
            (tmp / "news.json").write_text(json.dumps({"articles": [row("https://a/1", "İlham Əliyev qonağı qəbul edib", category="prezident")]}), encoding="utf-8")
            # Çıxış tutulur: skriptin «::error::» sətri sınaq jurnalına düşəndə Actions onu hər PR-da xəta qeydi kimi göstərirdi.
            said = io.StringIO()
            with patch.dict(os.environ, {"GITHUB_OUTPUT": str(tmp / "out"), "GITHUB_STEP_SUMMARY": str(tmp / "sum")}), contextlib.redirect_stdout(said):
                self.assertEqual(yoxla.main([str(tmp / "news.json"), "--out", str(tmp / "hesabat.md")]), 0)
                self.assertEqual((tmp / "out").read_text(encoding="utf-8"), "say=0\n")
                self.assertIn("təmizdir", (tmp / "hesabat.md").read_text(encoding="utf-8"))
                self.assertEqual(yoxla.main([str(tmp / "yoxdur.json")]), 2, "lent oxunmasa iş qırmızıdır, «təmizdir» deyilmir")
            self.assertIn("::error::Zuğulba yoxlanmadı", said.getvalue(), "oxunmayan lent işin jurnalında xəta kimi görünür")

    def test_the_workflow_only_reads_and_opens_an_issue(self):
        self.assertEqual(re.findall(r"(?m)^\s+(?:- )?uses: (\S+)", WORKFLOW), ["actions/checkout@fbc6f3992d24b796d5a048ff273f7fcc4a7b6c09"], "SHA ilə bərkidilib")
        self.assertRegex(WORKFLOW, r"(?m)^permissions:\n  contents: read\n  issues: write\n\n", "yalnız oxu və issue")
        self.assertIn("if: github.ref == 'refs/heads/main'", WORKFLOW)
        self.assertIn("workflow_dispatch:", WORKFLOW)
        self.assertIn("schedule:", WORKFLOW, "cədvəl ehtiyatdır")
        self.assertNotIn("${{ steps", WORKFLOW.split("run: |")[1], "addımın çıxışı skriptə mühit dəyişəni ilə keçir")
        for word in ("git push", "git commit", "contents: write", "secrets."):
            self.assertNotIn(word, WORKFLOW)
        source = (ROOT / ".github" / "scripts" / "zugulba_yoxla.py").read_text(encoding="utf-8")
        for word in ("write_news", "_write_atomic", "subprocess", "git "):
            self.assertNotIn(word, source, "gözətçi yalnız oxuyur")
        for name in ("updater.py", "content_policy.py", "reader_content.py", "assets/content-policy.js", ".github/scripts/zugulba_yoxla.py"):
            self.assertIn(f"            {name}\n", WORKFLOW, "skriptin yüklədiyi hər fayl çıxarılır")

    # ---------------------------------------------------------------- nəzarətçi zənciri gözətçini 6 saatda bir başladır
    def start(self, last, now="2026-11-29T12:30:00Z", fail=""):
        found = re.search(rf"(?m)^      - name: {re.escape(START)}\n((?:(?!      - ).*\n)*?)        run: \|\n((?:(?:          .*)?\n)+)", WATCHDOG)
        self.assertIsNotNone(found)
        head, script = found.group(1), textwrap.dedent(found.group(2))
        # Yoxlamalar düşsə də addım işləyir; yeganə əlavə şərt GitHub API büdcəsidir (sinif 2, tests/test_api_budce.py).
        self.assertRegex(head, r"if: \$\{\{ !cancelled\(\)(?: && steps\.budce\.outputs\.sinif2 != '0')? \}\}")
        every = re.search(r"ZUGULBA_EVERY: (\d+)", head).group(1)
        fake = textwrap.dedent('''
            gh() {
              echo "$*" >> "$FAKE/calls"
              case "$1 $2" in
                "run list") [ "$FAIL" = list ] && return 1; echo "$LAST" ;;
                "workflow run") [ "$FAIL" = run ] && return 1; echo "$*" >> "$FAKE/dispatched" ;;
                *) return 1 ;;
              esac
            }
            date() { if [ "$*" = "-u +%s" ]; then command date -u -d "$NOW" +%s; else command date "$@"; fi; }
        ''')
        with tempfile.TemporaryDirectory() as tmp:
            run = subprocess.run(["bash", "-c", fake + script], env=dict(os.environ, FAKE=tmp, LAST=last, NOW=now, FAIL=fail, ZUGULBA_EVERY=every),
                                 capture_output=True, text=True, timeout=30)
            for broken in ("syntax error", "command not found", "unbound variable"):
                self.assertNotIn(broken, run.stderr, run.stderr)
            path = pathlib.Path(tmp) / "dispatched"
            return run.returncode, path.read_text(encoding="utf-8").splitlines() if path.exists() else [], run.stdout

    @unittest.skipUnless(shutil.which("bash"), "bash lazımdır")
    def test_the_watchdog_chain_starts_the_watcher_once_per_six_hours(self):
        go = ["workflow run zugulba-yoxla.yml --ref main"]
        self.assertEqual(self.start("yox")[1], [], "heç işləməyib: ilk iş əl ilə (və ya cədvəllə) başlayır, zəncir sonra davam etdirir")
        self.assertEqual(self.start("2026-11-29T11:59:00Z")[1], go, "əvvəlki pəncərədə (06–12) işləyib")
        self.assertEqual(self.start("2026-11-29T12:01:00Z")[1], [], "bu pəncərədə artıq işləyib")
        self.assertEqual(self.start("2026-11-28T12:01:00Z")[1], go)
        code, sent, _ = self.start("2026-11-28T12:01:00Z", fail="list")
        self.assertEqual((code, sent), (0, []), "siyahı oxunmasa heç nə etmir və nəzarətçini qırmızı etmir")
        code, sent, out = self.start("2026-11-28T12:01:00Z", fail="run")
        self.assertEqual(code, 0)
        self.assertIn("::warning::", out)
        steps = re.findall(r"(?m)^      - name: (.+)$", WATCHDOG)
        self.assertLess(steps.index(START), len(steps) - 1, "zəncirin son addımı («Növbəti yoxlamanı başlat») yerində qalır")
        self.assertEqual(int(re.search(r"ZUGULBA_EVERY: (\d+)", WATCHDOG).group(1)), 6 * 3600)


if __name__ == "__main__":
    unittest.main()
