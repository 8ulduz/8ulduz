"""«Dinlə» səsləri (.github/scripts/ses.py): hansı xəbər səslənir, oxunan mətn necə qurulur."""
import datetime
import importlib.util
import pathlib
import unittest
from unittest import mock
import json

ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("ses", ROOT / ".github" / "scripts" / "ses.py")
ses = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ses)


class SesTest(unittest.TestCase):
    def test_pick_az_recent_newest_first(self):
        now = datetime.datetime(2026, 11, 7, 12, tzinfo=datetime.timezone.utc)
        at = lambda h: (now - datetime.timedelta(hours=h)).isoformat()
        row = lambda i, title, h, **kw: {"id": i * 16, "title": title, "source": "APA", "sourceUrl": f"https://apa.az/{i}",
                                         "category": "iqtisadiyyat", "publishedAt": at(h), "lang": "az", **kw}
        rows = [row("a", "Bakıda yeni park açıldı", 1), row("b", "Neft qiyməti artdı", 2, alts=[{"source": "Report", "title": "Neft qiyməti artdı", "sourceUrl": "https://report.az/1"}]),
                row("c", "Rus xəbəri", 1, lang="ru"), row("d", "Köhnə xəbər", 40), row("e", "Artıq səslənib", 1),
                {**row("f", "Keçidsiz", 1), "sourceUrl": "http://x.az/1"}]
        got = [a["title"] for a in ses.pick(rows, {"e" * 16}, now)]
        self.assertEqual(got, ["Bakıda yeni park açıldı", "Neft qiyməti artdı"])

    def test_script_reads_source_then_text_without_the_title(self):
        # Sahib, 2026-11-24: «başlıqları oxumasın» — mənbə, sonra yalnız mətn; mətn başlıqla başlayırsa o hissə də atılır.
        a = {"title": "Bakıda yağış.", "source": "APA", "summary": "Sabah paytaxtda güclü yağış gözlənilir."}
        self.assertEqual(ses.script_of(a, "Bakıda yağış. Sabah  güclü yağış gözlənilir, külək əsəcək."), "APA xəbər verir. Sabah güclü yağış gözlənilir, külək əsəcək.")
        self.assertEqual(ses.script_of(a, "Meteoroloqlar sabah güclü yağış gözləyir."), "APA xəbər verir. Meteoroloqlar sabah güclü yağış gözləyir.")
        self.assertEqual(ses.script_of(a, ""), "APA xəbər verir. Sabah paytaxtda güclü yağış gözlənilir.", "tam mətn alınmasa saytdakı xülasə")
        # Mətn də, xülasə də yoxdursa (və ya xülasə başlığın təkrarıdır) başlıq oxunur — səs boş qalmır
        self.assertEqual(ses.script_of({**a, "summary": ""}, ""), "APA xəbər verir. Bakıda yağış.")
        self.assertEqual(ses.script_of({**a, "summary": "Bakıda yağış"}, ""), "APA xəbər verir. Bakıda yağış.")
        self.assertEqual(ses.script_of({**a, "summary": "Qısa"}, ""), "APA xəbər verir. Bakıda yağış. Qısa")
        self.assertEqual(ses.script_of({"title": "Bakıda yağış", "summary": ""}, ""), "Bakıda yağış.")

    def test_voice_reads_like_a_person(self):
        """Sahib, 2026-11-23: «saytda da düzgün oxunsun» — Babək də Saranın oxunuş qaydaları ilə oxuyur (az_text.for_voice):
        rəqəm şəkilçisi ilə, qısaltma, mənbə adı, dərəcə; durğu qalır. Qaydalardan əvvəlki səslər bir dəfə yenidən yazılır."""
        a = {"title": "ABŞ-da 19-da seçki", "source": "8ULDUZ", "summary": ""}
        self.assertEqual(ses.spoken(a, "Gündüz +17° olacaq, BMT-nin hesabatı Modern.az-da. Seçki noyabrın 25-də (bazar günü) keçiriləcək."),
                         "səkkiz ulduz xəbər verir. Gündüz on yeddi dərəcə olacaq, be em tenin hesabatı Modern nöqtə azda. "
                         "Seçki noyabrın iyirmi beşində, bazar günü, keçiriləcək.")
        # Vaxta yox, index.json-dakı «o» nişanına baxılır: qaydalarla yazılmamış hər səs (nə vaxt yazılmasından asılı olmayaraq)
        self.assertEqual(ses.voice_redo({"a" * 16: 1, "b" * 16: 1}, {"b" * 16}), {"a" * 16})
        src = (ROOT / ".github" / "scripts" / "ses.py").read_text(encoding="utf-8")
        self.assertIn('(read.add if az_text else read.discard)(a["id"])', src)
        # Qaydaların nəşri (2026-11-24) dəyişəndə köhnə «o» siyahısı sayılmır: bütün hazır səslər bir dəfə yenidən səslənir
        self.assertIn('read = set(index.get("o") or []) if index.get("ov") == VOICE_RULES else set()', src)
        self.assertIn('"ov": VOICE_RULES', src)
        self.assertIn('"o": sorted(read & set(have))', src, "silinmiş səsin nömrəsi nişan siyahısında qalmır")

    def test_minute_feed_stories_are_added_once(self):
        feed = [{"id": "a" * 16, "title": "Köhnə"}]
        live = [{"id": "b" * 16, "title": "Təzə"}, {"id": "a" * 16, "title": "Köhnə"}]
        self.assertEqual([a["title"] for a in ses.merged(feed, live)], ["Təzə", "Köhnə"])

    def test_babek_has_one_presenter_tempo(self):
        self.assertEqual(ses.RATE, "+12%")
        src = (ROOT / ".github" / "scripts" / "ses.py").read_text(encoding="utf-8")
        self.assertIn('Communicate(text, VOICE, rate=RATE, pitch="+0Hz")', src)
        edge = (ROOT / ".github" / "ses-worker" / "edge-tts.js").read_text(encoding="utf-8")
        worker = (ROOT / ".github" / "ses-worker" / "worker.js").read_text(encoding="utf-8")
        self.assertIn(f'export const RATE = "{ses.RATE}"', edge)
        self.assertIn("rate='${RATE}'", edge)
        self.assertIn('VOICE, RATE } from "./edge-tts.js"', worker)
        self.assertIn('rate="${RATE}"', worker)
        client = (ROOT / "assets" / "dinle.js").read_text(encoding="utf-8")
        self.assertIn('const BABEK = 12;', client)
        self.assertNotIn("gemini", worker.lower())
        self.assertNotIn("Algieba", worker)

    def test_tempo_change_survives_several_small_batches(self):
        # Birinci dövrədə yalnız bir səs hazırdır. İkinci dövrədə köhnələr
        # ayrıca tanınır. Əvəzlənmiş, silinmiş və Algieba faylları siyahıdan çıxır.
        now = datetime.datetime.now(datetime.timezone.utc)
        a, b, c, d, e = (letter * 16 for letter in "abcde")
        have = {i: "blob" for i in (a, b, c, d, e)}
        pending = ses.old_rates({"br": "+15%"}, have, {c})
        self.assertEqual(pending, {i: "+15%" for i in (a, b, d, e)})
        pending.pop(a)
        del have[d]
        with mock.patch.object(ses, "git", return_value="hash") as git:
            ses.publish("unused", have, [], {}, set(), set(), {c, e}, "2026-12-31", 1, now, pending=pending)
        idx = json.loads(git.call_args_list[0].kwargs["data"])
        self.assertEqual(idx["br"], "+12%")
        self.assertEqual(idx["brPrev"], {b: "+15%"})
        self.assertEqual(ses.old_rates(idx, have, {c, e}), {b: "+15%"})

    def test_renewals_bound_source_attempts_and_rotate(self):
        now = datetime.datetime.now(datetime.timezone.utc)
        rows = list(range(2 * ses.PER_RUN))
        first = ses.renewals(rows, now)
        later = ses.renewals(rows, now + datetime.timedelta(minutes=ses.PER_RUN))
        self.assertEqual(len(first), ses.PER_RUN)
        self.assertEqual(sorted(first + later), rows)

    def test_gemini_only_preserves_existing_babek_and_stops_after_quota(self):
        now = datetime.datetime.now(datetime.timezone.utc)
        i = "a" * 16
        story = {"id": i, "title": "Xəbər", "category": "prezident", "publishedAt": now.isoformat()}
        tree = f"100644 blob old\t{i}.mp3\n100644 blob index\tindex.json"
        idx = {"br": "+15%"}
        with mock.patch.multiple(ses, gemini_keys=lambda: ["mock"], live_rows=lambda _: [],
                                 fetch=lambda *_: json.dumps({"articles": [story] * 50}),
                                 git=lambda _, cmd, *_a: tree if cmd == "ls-tree" else json.dumps(idx),
                                 source_text=lambda *_: "Xəbərin tam mətni."), \
                mock.patch.object(ses, "gemini_tts", side_effect=RuntimeError("429")) as say, \
                mock.patch.object(ses, "publish") as publish:
            ses.gemini_only("unused")
            args = publish.call_args.args
            self.assertEqual(args[1], {i: "old"})
            self.assertEqual(args[-1], {i: "+15%"})
            self.assertEqual(args[-2], ses.baku_day(now))
            idx["gq"] = args[-2]
            ses.gemini_only("unused")
            say.assert_called_once()
            publish.assert_called_once()

    def test_main_stories_are_hero_or_fresh_important_news(self):
        now = datetime.datetime(2026, 12, 30, 12, tzinfo=datetime.timezone.utc)
        at = lambda h: (now - datetime.timedelta(hours=h)).isoformat()
        row = lambda i, **kw: {"id": i * 16, "title": "Xəbər " + i, "source": "APA", "sourceUrl": f"https://apa.az/{i}",
                               "category": "medeniyyet", "publishedAt": at(1), "lang": "az", "imageUrl": "https://img/" + i, **kw}
        hero_row = row("a", alts=[{"source": "Report"}])
        fresh_pres = row("b", category="prezident", publishedAt=at(1), imageUrl="")
        old_pres = row("c", category="prezident", publishedAt=at(5), imageUrl="")
        plain = row("d", publishedAt=at(1), imageUrl="")
        two = row("e", publishedAt=at(1), imageUrl="", alts=[{"source": "Report"}])
        feed = [hero_row, fresh_pres, old_pres, plain, two]
        hero = ses.hero_ids(feed, now)
        self.assertIn(hero_row["id"], hero)
        self.assertTrue(ses.is_main(hero_row, hero, now))
        self.assertTrue(ses.is_main(fresh_pres, hero, now), "təzə prezident xəbəri mühümdür")
        self.assertTrue(ses.is_main(two, set(), now), "iki mənbəli təzə xəbər mühümdür")
        self.assertFalse(ses.is_main(old_pres, hero, now))
        self.assertFalse(ses.is_main(plain, set(), now))
        self.assertEqual(ses.GEMINI_VOICE, "Algieba")
        self.assertLessEqual(ses.GEMINI_PER_RUN, 2)
        self.assertLessEqual(ses.GEMINI_DAY, 40)

    def test_gemini_quota_or_error_falls_back_and_pcm_is_not_retimed(self):
        src = (ROOT / ".github" / "scripts" / "ses.py").read_text(encoding="utf-8")
        self.assertIn("→ babək", src)
        self.assertNotIn("atempo", src)
        self.assertIn('"-ar", "16000"', src)
        wf = (ROOT / ".github" / "ses-reposu" / "ses.yml").read_text(encoding="utf-8")
        self.assertIn("secrets.GEMINI_API_KEY", wf)
        self.assertNotIn("GEMINI_API_KEY_2", wf)
        self.assertNotIn("GEMINI_API_KEY_3", wf)
        self.assertFalse((ROOT / ".github" / "workflows" / "ses-gemini.yml").exists())
        self.assertIn("if e.code == 429:", src)
        self.assertIn('"gq"', src)
        import os
        import urllib.error
        calls = []

        def quota(req, timeout=60):
            calls.append(req.full_url)
            raise urllib.error.HTTPError(req.full_url, 429, "quota", None, None)

        old = os.environ.get("GEMINI_API_KEY")
        os.environ["GEMINI_API_KEY"] = "test-key"
        try:
            with self.assertRaises(RuntimeError) as err:
                ses.gemini_tts("Salam", quota)
            self.assertIn("429", str(err.exception))
        finally:
            if old is None:
                os.environ.pop("GEMINI_API_KEY", None)
            else:
                os.environ["GEMINI_API_KEY"] = old
        self.assertEqual(len(calls), 1, "429-dan sonra növbəti model çağırılmır")

    def test_small_batches_so_a_new_story_is_voiced_within_a_minute(self):
        # Sahib, 2026-11-08: «bizim hədəf anında dinləyə bilməkdir». 40-lıq dəstədə təzə xəbər ~5 dəqiqə gözləyirdi.
        self.assertLessEqual(ses.PER_RUN, 8)
        wf = (ROOT / ".github" / "ses-reposu" / "ses.yml").read_text(encoding="utf-8")
        self.assertIn('cron: "*/10 * * * *"', wf)
        self.assertIn("sleep 15", wf)
        # Cədvəl gecikir/buraxılır: iş bitəndə növbətini özü işə salır.
        self.assertIn("actions: write", wf)
        self.assertIn('gh workflow run ses.yml -R "${{ github.repository }}"', wf)

    def test_voices_made_before_the_text_cleanup_are_made_again(self):
        a, b = "a" * 16, "b" * 16
        self.assertEqual(ses.stale({a: 1, b: 1}, {a: ses.CLEAN_AT - 60, b: ses.CLEAN_AT + 60}), {a})

    def test_full_store_makes_room_for_newer_stories_only(self):
        now = 1_800_000_000
        a, b, c = "a" * 16, "b" * 16, "c" * 16
        pub = {a: now - 20 * 3600, c: now - 3600}
        born = {a: now - 3600, b: now - 2 * 3600, c: now - 600}
        self.assertEqual(ses.evict({a: 1, b: 1, c: 1}, {a, c}, pub, born, now), b, "əvvəl lentdən çıxmış səs")
        self.assertEqual(ses.evict({a: 1, c: 1}, {a, c}, pub, born, now - 1800), a, "sonra ən köhnə xəbər")
        self.assertIsNone(ses.evict({c: 1}, {c}, pub, born, now - 5 * 3600), "təzə xəbər köhnə xəbər üçün silinmir")

    def test_long_text_is_cut_at_a_sentence(self):
        text = ("Bir cümlə budur. " * 400).strip()
        out = ses.clip(text, 1000)
        self.assertLessEqual(len(out), 1000)
        self.assertTrue(out.endswith("."))


if __name__ == "__main__":
    unittest.main()


class HostRedoTest(unittest.TestCase):
    def test_only_listed_source_audio_written_before_the_fix_is_redone(self):
        t = ses.REDO_HOSTS["oxu24.com"]
        feed = [{"id": "a" * 16, "sourceUrl": "https://oxu24.com/az/cemiyyet/1/x"}, {"id": "b" * 16, "sourceUrl": "https://www.oxu24.com/az/2"},
                {"id": "c" * 16, "sourceUrl": "https://apa.az/3"}, {"id": "d" * 16, "sourceUrl": "https://oxu24.com/az/4"}]
        have = {"a" * 16: "h", "b" * 16: "h", "c" * 16: "h", "d" * 16: "h"}
        born = {"a" * 16: t - 60, "b" * 16: t - 60, "c" * 16: t - 60, "d" * 16: t + 60}
        self.assertEqual(ses.host_redo(have, born, feed), {"a" * 16, "b" * 16}, "yalnız Oxu24, yalnız düzəlişdən əvvəlki səs")


class SpokenTextTest(unittest.TestCase):
    """Sahib, 2026-11-10: «ikincidə ortada video sözü keçir — lazımsız yerlər oxunmasın»."""

    def test_cop_is_read_as_a_word(self):
        """Sahib, 2026-11-10: «kop 31 yerinə co o p deyir»."""
        self.assertEqual(ses.spoken_text("ölkənin COP31 hazırlıqlarına və COP-29 irsinə"), "ölkənin Kop 31 hazırlıqlarına və Kop 29 irsinə")
        self.assertEqual(ses.spoken_title("COP iclası Bakıda"), "Kop iclası Bakıda")
        self.assertEqual(ses.spoken_text("ABŞ və BMT COPE"), "ABŞ və BMT COPE")
        feed = [{"id": "a" * 16, "title": "X", "summary": "COP31 hazırlığı"}, {"id": "b" * 16, "title": "Y", "summary": "adi"},
                {"id": "c" * 16, "title": "COP31", "summary": ""}]
        have = {"a" * 16: 1, "b" * 16: 1, "c" * 16: 1}
        born = {"a" * 16: ses.SAY_AT - 60, "b" * 16: ses.SAY_AT - 60, "c" * 16: ses.SAY_AT + 60}
        self.assertEqual(ses.say_redo(have, born, feed), {"a" * 16})

    def test_title_markers_are_not_read(self):
        cases = {
            'Cevdet Yılmaz: "Ərdoğanla Əliyevin görüşü yayılan dezinformasiyalara ən yaxşı cavab oldu" - Video':
                'Cevdet Yılmaz: "Ərdoğanla Əliyevin görüşü yayılan dezinformasiyalara ən yaxşı cavab oldu"',
            "Cəbrayılda Meşə Təlim Mərkəzi açıldı - Foto": "Cəbrayılda Meşə Təlim Mərkəzi açıldı",
            "Anıtqəbirdə böyük izdiham (FOTO)": "Anıtqəbirdə böyük izdiham",
            "Bakıda güclü yağış [VİDEO]": "Bakıda güclü yağış",
            "VİDEO: Qəzanın anı kameraya düşdü": "Qəzanın anı kameraya düşdü",
            "Yeni körpü açıldı - FOTO/VİDEO": "Yeni körpü açıldı",
            "Yeni körpü (Foto+Video)": "Yeni körpü",
            "Prezident tədbirdə iştirak edib - YENİLƏNİB": "Prezident tədbirdə iştirak edib",
        }
        for raw, want in cases.items():
            with self.subTest(raw=raw):
                self.assertEqual(ses.spoken_title(raw), want)

    def test_ordinary_words_stay(self):
        for t in ("Qəzanın videosu yayıldı", "Videoda polis görünür", "Foto sərgisi açıldı", "Video oyunlar bazarı böyüyür"):
            with self.subTest(t=t):
                self.assertEqual(ses.spoken_title(t), t)

    def test_body_marker_sentences_and_credits_are_dropped(self):
        body = "Görüş Ankarada keçirilib. Video. Tərəflər əməkdaşlığı müzakirə edib. Foto: APA. Videoda nazir danışır."
        self.assertEqual(ses.spoken_text(body), "Görüş Ankarada keçirilib. Tərəflər əməkdaşlığı müzakirə edib. Videoda nazir danışır.")

    def test_script_reads_clean_title(self):
        # Başlıq yalnız mətn yoxdursa oxunur (2026-11-24); onda da nişansız («- Foto» oxunmur)
        a = {"title": "Cəbrayılda mərkəz açıldı - Foto", "source": "Oxu.az", "summary": "Mərkəz açıldı. Foto: Oxu.az"}
        self.assertEqual(ses.script_of(a, ""), "Oxu.az xəbər verir. Cəbrayılda mərkəz açıldı. Mərkəz açıldı.")
        self.assertEqual(ses.script_of(a, "Cəbrayılda yeni tibb mərkəzi istifadəyə verilib, sakinlər üçün pulsuz müayinə başlayıb."),
                         "Oxu.az xəbər verir. Cəbrayılda yeni tibb mərkəzi istifadəyə verilib, sakinlər üçün pulsuz müayinə başlayıb.")

    def test_old_audio_of_marked_titles_is_redone_once(self):
        at = ses.MARK_AT
        feed = [{"id": "a" * 16, "title": "Görüş keçirildi - Video"}, {"id": "b" * 16, "title": "Görüş keçirildi"},
                {"id": "c" * 16, "title": "Körpü açıldı (FOTO)"}]
        have = {"a" * 16: "h", "b" * 16: "h", "c" * 16: "h"}
        born = {"a" * 16: at - 60, "b" * 16: at - 60, "c" * 16: at + 60}
        self.assertEqual(ses.marker_redo(have, born, feed), {"a" * 16}, "yalnız nişanlı və düzəlişdən əvvəlki səs")


class SourceTextTest(unittest.TestCase):
    """Sahib, 2026-11-12: «dinləməni tam düzəlt hər bir saytda»."""
    BODY = "Bu xəbərin mətni kifayət qədər uzundur və oxucuya hadisə haqqında ətraflı məlumat verir. " * 4
    PAGE = "<article><p>" + BODY + "</p><p>İkinci abzas: " + BODY + "</p></article>"

    def test_dropped_connection_is_retried_once_but_a_refusal_is_not(self):
        import urllib.error
        calls = []

        def flaky(url):
            calls.append(url)
            if len(calls) == 1:
                raise ConnectionResetError("reset")
            return self.PAGE
        self.assertIn("İkinci abzas", ses.source_text({"sourceUrl": "https://babek-ih.gov.az/az/news/1"}, {}, flaky, 0))
        self.assertEqual(len(calls), 2)
        calls.clear()

        def refused(url):
            calls.append(url)
            raise urllib.error.HTTPError(url, 403, "Forbidden", None, None)
        self.assertEqual(ses.source_text({"sourceUrl": "https://oxu.az/1"}, {}, refused, 0), "")
        self.assertEqual(calls, ["https://oxu.az/1"], "rədd edən sayt təkrar soruşulmur, başqa yolla da açılmır")

    def test_report_text_comes_from_its_own_feed_when_the_page_is_refused(self):
        import urllib.error
        calls = []
        xml = "<item><link>https://report.az/a/2</link><content:encoded><![CDATA[<p>" + self.BODY + "</p><p>Feed abzası: " + self.BODY + "</p>]]></content:encoded></item>"

        def get(url):
            calls.append(url)
            if url.endswith("/rss"):
                return xml
            raise urllib.error.HTTPError(url, 403, "Forbidden", None, None)
        feeds = {}
        self.assertIn("Feed abzası", ses.source_text({"sourceUrl": "https://report.az/a/2"}, feeds, get, 0))
        self.assertEqual(ses.source_text({"sourceUrl": "https://report.az/a/9"}, feeds, get, 0), "")
        self.assertEqual(sum(1 for u in calls if u == "https://report.az/rss"), 1, "lent bir dövrədə bir dəfə alınır")

    def test_non_ascii_address_is_requested_percent_encoded(self):
        seen = []

        class R:
            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False

            def read(self, n):
                return b"ok"
        orig = ses.urllib.request.urlopen
        ses.urllib.request.urlopen = lambda req, timeout=0: (seen.append(req.full_url), R())[1]
        try:
            self.assertEqual(ses.fetch("https://azvision.az/news/1/prezident–xəbər.html?a=1&b=%20"), "ok")
        finally:
            ses.urllib.request.urlopen = orig
        self.assertEqual(seen, ["https://azvision.az/news/1/prezident%E2%80%93x%C9%99b%C9%99r.html?a=1&b=%20"])

    def test_fixed_sources_audio_from_before_the_fix_is_voiced_again(self):
        t = ses.REDO_HOSTS["teleqraf.az"]
        feed = [{"id": "a" * 16, "sourceUrl": "https://teleqraf.az/news/1.html"}, {"id": "b" * 16, "sourceUrl": "https://dashkesen-ih.gov.az/az/news/2"},
                {"id": "c" * 16, "sourceUrl": "https://apa.az/3"}, {"id": "d" * 16, "sourceUrl": "https://www.report.az/4"}, {"id": "e" * 16, "sourceUrl": "https://ordu.az/5"}]
        have = {a["id"]: "h" for a in feed}
        born = {"a" * 16: t - 60, "b" * 16: t - 60, "c" * 16: t - 60, "d" * 16: t - 60, "e" * 16: t + 60}
        self.assertEqual(ses.host_redo(have, born, feed), {"a" * 16, "b" * 16, "d" * 16})
        self.assertLess(t, datetime.datetime.now(datetime.timezone.utc).timestamp() + 3600, "gələcək vaxt səsi dönə-dönə yenidən yazdırar")


class ShortVoiceListTest(unittest.TestCase):
    """Sahib, 2026-11-12: «Bütün mənbələr tam və düzgün oxunsun!» — mətnsiz yazılmış səslər index.json «q» siyahısındadır;
    «Dinlə» serveri belə xəbərdə dinləyən basanda əvvəl mənbədən tam mətni sınayır (ses-worker)."""

    def test_voices_written_without_body_text_are_listed_for_the_listen_server(self):
        src = (ROOT / ".github" / "scripts" / "ses.py").read_text(encoding="utf-8")
        self.assertIn('short = set(index.get("q") or [])', src)
        self.assertIn('(short.discard if body else short.add)(a["id"])', src)
        self.assertIn('"q": sorted(short & set(have))', src, "silinmiş səsin nömrəsi siyahıda qalmır")
        worker = (ROOT / ".github" / "ses-worker" / "worker.js").read_text(encoding="utf-8")
        self.assertIn("new Set(j.q || [])", worker)

    def test_refusing_sources_are_voiced_once_more_so_they_enter_the_list(self):
        t = ses.REDO_HOSTS["oxu.az"]
        self.assertEqual(ses.REDO_HOSTS["report.az"], t)
        self.assertGreater(t, ses.REDO_HOSTS["teleqraf.az"])
        self.assertLess(t, datetime.datetime.now(datetime.timezone.utc).timestamp() + 3600, "gələcək vaxt səsi dönə-dönə yenidən yazdırar")
        feed = [{"id": "a" * 16, "sourceUrl": "https://oxu.az/cemiyyet/1"}, {"id": "b" * 16, "sourceUrl": "https://apa.az/2"}]
        self.assertEqual(ses.host_redo({"a" * 16: "h", "b" * 16: "h"}, {"a" * 16: t - 60, "b" * 16: t - 60}, feed), {"a" * 16})
