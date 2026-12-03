"""X yazıcısı (.github/scripts/x_yazici.py): namizəd süzgəci, mp4 seçimi, iş axınının icazələri. Şəbəkə və Claude yoxdur."""
import json
import datetime
import importlib.util
import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
_spec = importlib.util.spec_from_file_location("x_yazici", ROOT / ".github" / "scripts" / "x_yazici.py")
xy = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(xy)

NOW = datetime.datetime(2026, 11, 19, 10, 0, tzinfo=datetime.timezone.utc)


def post(**kw):
    base = {"id": "2123096874748186946", "text": "Yeni transferlerimiz ilk antrenmanına çıktı. 3 grup halinde çalışma yapıldı.",
            "author": {"screen_name": "GalatasaraySK"}, "created_timestamp": NOW.timestamp() - 3600,
            "reposted_by": None, "replying_to": None, "likes": 100, "reposts": 10,
            "media": {"videos": [{"thumbnail_url": "https://pbs.twimg.com/amplify_video_thumb/1/img/a.jpg", "width": 720, "height": 1280,
                                  "formats": [{"url": "https://video.twimg.com/a/pl/x.m3u8", "container": "m3u8"},
                                              {"url": "https://video.twimg.com/a/vid/320x568/a.mp4?tag=29", "bitrate": 632000, "container": "mp4"},
                                              {"url": "https://video.twimg.com/a/vid/480x852/b.mp4?tag=29", "bitrate": 950000, "container": "mp4"},
                                              {"url": "https://video.twimg.com/a/vid/720x1280/c.mp4?tag=29", "bitrate": 2176000, "container": "mp4"}]}]}}
    base.update(kw)
    return base


class CandidateTest(unittest.TestCase):
    def test_good_post_becomes_a_row_without_text(self):
        c = xy.candidate("GalatasaraySK", post(), set(), NOW)
        self.assertEqual(c["video"], "https://video.twimg.com/a/vid/480x852/b.mp4?tag=29", "≤ 1 Mbit/s olanların ən yaxşısı")
        self.assertEqual((c["w"], c["h"], c["handle"]), (720, 1280, "GalatasaraySK"))
        self.assertEqual(c["post"], "https://x.com/GalatasaraySK/status/2123096874748186946")
        self.assertNotIn("title", c)

    def test_filtered_posts(self):
        cases = [post(reposted_by={"screen_name": "x"}), post(replying_to="a"), post(created_timestamp=NOW.timestamp() - 7 * 3600),
                 post(media={}), post(author={"screen_name": "thshaber"}),
                 post(text="Bakü'de oynanacak Karabağ maçı öncesi son antrenman."), post(text="Azerbaycan ile 2 anlaşma imzalandı."),
                 post(media={"videos": [{**post()["media"]["videos"][0], "formats": [{"url": "https://video.twimg.com/a.mp4", "bitrate": 5000000, "container": "mp4"}]}]})]
        for p in cases:
            self.assertIsNone(xy.candidate("GalatasaraySK", p, set(), NOW), p)
        self.assertIsNone(xy.candidate("GalatasaraySK", post(), {"2123096874748186946"}, NOW), "növbədə olan təkrar götürülmür")


class GeminiTest(unittest.TestCase):
    def test_timeout_moves_to_next_model_instead_of_crashing(self):
        import io
        import json
        from unittest import mock
        calls = []

        def fake_urlopen(req, timeout=None):
            calls.append(req.full_url)
            if "slow" in req.full_url:
                raise TimeoutError("The read operation timed out")
            return io.BytesIO(json.dumps({"candidates": [{"content": {"parts": [{"text": "[]"}]}}]}).encode("utf-8"))

        with mock.patch.object(xy, "_safe_models", return_value=["slow-flash", "ok-flash"]), \
             mock.patch.object(xy.urllib.request, "urlopen", fake_urlopen), mock.patch.object(xy.time, "sleep"):
            self.assertEqual(xy.ask_gemini("p", "k"), "[]")
        self.assertEqual(len(calls), 2, "gecikən model bir dəfə soruşulur, sonra növbəti")
        self.assertIn("ok-flash", calls[1])


class QuotaTest(unittest.TestCase):
    """2026-11-23: açarın flash kvotası günün ortasında bitdi (başqa işlər də eyni açarı işlədir). Hər model 3 dəfə, 90 s gözlənilirdi
    (bir işdə 18 dəqiqə), qısa videolar izahsız qaldı."""

    def test_quota_error_moves_on_at_once_and_lite_is_tried_only_for_reels(self):
        import io
        import urllib.error
        from unittest import mock
        calls, sleeps = [], []

        def fake_urlopen(req, timeout=None):
            calls.append(req.full_url.rsplit("/", 1)[-1].split(":")[0])
            if "lite" in req.full_url:
                return io.BytesIO(json.dumps({"candidates": [{"content": {"parts": [{"text": "[]"}]}}]}).encode("utf-8"))
            body = io.BytesIO(json.dumps({"error": {"message": "You exceeded your current quota, please check your plan"}}).encode("utf-8"))
            raise urllib.error.HTTPError(req.full_url, 429, "Too Many Requests", {}, body)

        def models(key, lite=False):
            return ["new-flash-lite"] if lite else ["b-flash", "a-flash"]
        # Əvvəlki qayda (X_LITE=0): flash, lite yalnız qısa videolar üçün. 2026-12-03-dən susmaya görə lite əvvəldir — GeminiPayTest.
        with mock.patch.object(xy, "_safe_models", models), mock.patch.object(xy, "GEMINI_MODEL", ""), mock.patch.object(xy, "X_LITE", False), \
             mock.patch.object(xy.urllib.request, "urlopen", fake_urlopen), mock.patch.object(xy.time, "sleep", sleeps.append):
            self.assertEqual(xy.ask_gemini("p", "k"), "", "xəbər yazısı «lite» işlətmir")
            self.assertEqual(calls, ["b-flash", "a-flash"], "kvota xətasında hər model bir dəfə")
            self.assertEqual(sleeps, [], "kvota bitibsə gözləmək kömək etmir")
            calls.clear()
            self.assertEqual(xy.ask_gemini("p", "k", xy.REELS_TOKENS, lite=True), "[]")
            self.assertEqual(calls, ["b-flash", "a-flash", "new-flash-lite"], "flash bitəndə lite")


class ReelQueueTest(unittest.TestCase):
    """main(): sahib 2026-11-23 — «Geminidən başqa daha dayanıqlı bir yol tap pulsuz. … Alınmırsa izah lazım deyil. 20-80 yaş arası ən çox
    baxılan videolar olsun». Növbəyə ən çox baxılan, təzə, təkrarsız videolar yazılır (Gemini olsa da, olmasa da); usta işi həftə qalır."""

    def run_main(self, reels, cands, answer):
        import tempfile
        from unittest import mock
        at = datetime.datetime(2026, 11, 19, 12, 30, tzinfo=datetime.timezone.utc)   # Bakı 16:30: xəbər yazılmır, qısa video yığılır

        class FakeDT(datetime.datetime):
            @classmethod
            def now(cls, tz=None):
                return at
        xy.REEL_META.clear()
        self.addCleanup(xy.REEL_META.clear)
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            (root / "oz_x.json").write_text(json.dumps({"v": 1, "items": [], "reels": reels}), encoding="utf-8")
            with mock.patch.object(xy, "ROOT", root), mock.patch.object(xy.datetime, "datetime", FakeDT), \
                 mock.patch.object(xy, "collect", return_value=(cands, [])), mock.patch.object(xy, "ask_gemini", return_value=answer), \
                 mock.patch.object(xy, "fetch_json", side_effect=OSError("şəbəkə yoxdur")), mock.patch.object(xy.time, "sleep"), \
                 mock.patch.dict(xy.os.environ, {"GEMINI_API_KEY": "k"}):
                self.assertEqual(xy.main(), 0)
            return json.loads((root / "oz_x.json").read_text(encoding="utf-8")).get("reels", [])

    def cand(self, h, pid, mid=None, hours=1, views=250000, **kw):
        at = datetime.datetime(2026, 11, 19, 12, 30, tzinfo=datetime.timezone.utc)
        c = xy.candidate(h, post(author={"screen_name": h}, id=pid, created_timestamp=at.timestamp() - hours * 3600, views=views, **kw),
                         set(), at, xy.REEL_WINDOW)
        when = at - datetime.timedelta(hours=hours)
        mid = mid or ((int(when.timestamp() * 1000) - 1288834974657) << 22) + int(pid[-3:])   # X media nömrəsi: yüklənmə vaxtı
        c["video"] = f"https://video.twimg.com/amplify_video/{mid}/vid/avc1/480x852/b.mp4?tag=29"
        c["reel_only"] = h not in xy.xm.HESABLAR
        return c

    def test_gemini_down_still_writes_the_most_watched_videos_without_a_caption(self):
        fresh = self.cand("LFC", "2123096874748187001", None)
        bare = {k: fresh[k] for k in ("id", "handle", "post", "video", "poster", "w", "h", "at")} | {"src": fresh["src"], "sinif": "h"}
        craft = {**bare, "id": "2123096874748187002", "post": "https://x.com/LFC/status/2123096874748187002", "c": "Usta köhnə stulu bərpa edir",
                 "sinif": "u", "at": "2026-11-14T12:00:00+00:00",
                 "video": "https://video.twimg.com/amplify_video/2113713055204831233/vid/avc1/480x852/b.mp4?tag=29"}
        news = self.cand("CollinRugg", "2123096874748187004", None, views=2000000, text="Trump whispers to Macron during the summit photo")
        low = self.cand("LFC", "2123096874748187005", None, views=900)
        out = self.run_main([bare, craft], [self.cand("LFC", "2123096874748187003", None), news, low], "")
        ids = [r["id"] for r in out]
        self.assertEqual(ids[:2], ["2123096874748187001", "2123096874748187002"], "növbədəki izahsız sətir də, 5 günlük usta işi də qalır")
        self.assertEqual(set(ids[2:]), {"2123096874748187003", "2123096874748187004"}, "Gemini düşəndə də ən çox baxılan yeni videolar yazılır")
        self.assertNotIn("2123096874748187005", ids, "900 baxış — «boş» video yazılmır")
        row = next(r for r in out if r["id"] == "2123096874748187004")
        self.assertNotIn("c", row, "izah alınmırsa izahsız (sahib: «Alınmırsa izah lazım deyil»)")
        self.assertEqual((row["v"], row["sinif"]), (2000000, "h"), "X-in baxış sayı saxlanır")
        self.assertIsNone(xy.xm.reel_check(row))

    def test_fresh_videos_and_one_copy_of_each_caption_when_gemini_gives_one(self):
        a = self.cand("LFC", "2123096874748187011", None)
        same = self.cand("NBA", "2123096874748187012", None)
        same["video"] = a["video"].replace("480x852", "720x1280")   # eyni video başqa paylaşımda
        bare = self.cand("F1", "2123096874748187013", None)
        old = self.cand("Rainmaker1973", "2123096874748187014", "1547039729014784001")   # 2022-ci ilin klipi
        answer = json.dumps([{"id": a["id"], "s": "hadise", "c": "Futbolçu meydanın ortasından qol vurur"},
                             {"id": same["id"], "s": "hadise", "c": "Eyni qol başqa hesabdan"},
                             {"id": bare["id"], "s": "hadise"},
                             {"id": old["id"], "s": "hadise", "c": "Köhnə klip yenidən paylaşılıb"}], ensure_ascii=False)
        out = self.run_main([], [a, same, bare, old], answer)
        self.assertEqual(sorted(r["id"] for r in out), [a["id"], bare["id"]], "köhnə klip və eyni videonun ikinci nüsxəsi yazılmır")
        self.assertEqual(next(r for r in out if r["id"] == a["id"])["c"], "Futbolçu meydanın ortasından qol vurur")
        self.assertNotIn("c", next(r for r in out if r["id"] == bare["id"]), "Gemini izah verməsə video izahsız qalır")

    def test_captions_also_in_russian_and_english_for_those_readers(self):
        """Sahib 2026-11-24: «videoları tam şəkildə rus və ingilis dillərində də verməliyik»."""
        a = self.cand("LFC", "2123096874748187031", None)
        b = self.cand("NBA", "2123096874748187032", None)
        answer = json.dumps([{"id": a["id"], "s": "hadise", "c": "Futbolçu meydanın ortasından qol vurur",
                              "ru": "Футболист забивает гол с центра поля", "en": "A player scores from the halfway line"},
                             {"id": b["id"], "s": "hadise", "c": "Basketbolçu son saniyədə qələbə qazandırır",
                              "ru": "Решающий бросок в Баку", "en": "x"}], ensure_ascii=False)
        out = {r["id"]: r for r in self.run_main([], [a, b], answer)}
        self.assertEqual((out[a["id"]]["ru"], out[a["id"]]["en"]), ("Футболист забивает гол с центра поля", "A player scores from the halfway line"))
        self.assertIn("rus («ru») və ingilis («en»)", xy.REELS_PROMPT)
        self.assertNotIn("en", out.get(b["id"], {}), "biçimi pozulan izah düşür, video qalır")
        if b["id"] in out:
            self.assertNotIn("ru", out[b["id"]], "Bakı keçən rus izahı da qırmızı xətt 2-dir")
        row = {**out[a["id"]], "ru": "Матч в Азербайджане"}
        self.assertIn("ru:", xy.xm.reel_check(row) or "", "növbədəki sətirdə də yoxlanır")

    def test_sensitive_noted_and_gambling_posts_never_become_candidates(self):
        """Gemini-siz süzgəc: X-in «possibly_sensitive» nişanı (ağır və açıq-saçıq kadr), icma qeydi (yanlış məlumat), mərc və qumar."""
        self.assertIsNotNone(self.cand("CollinRugg", "2123096874748187021"))
        for kw in ({"possibly_sensitive": True}, {"community_note": {"text": "Bu video 2019-cu ilə aiddir"}},
                   {"text": "Win big tonight at Roobet casino with our code"}, {"text": "WARNING: graphic footage from the scene"},
                   {"text": "Canlı bahis fırsatı burada, hemen üye ol"}):
            p = post(author={"screen_name": "CollinRugg"}, id="2123096874748187022", views=900000, **kw)
            self.assertIsNone(xy.candidate("CollinRugg", p, set(), NOW, xy.REEL_WINDOW), kw)

    def test_queued_counts_are_refreshed_and_flagged_posts_leave(self):
        now = datetime.datetime(2026, 11, 19, 12, 30, tzinfo=datetime.timezone.utc)
        rows = [{"id": "1", "handle": "LFC", "at": "2026-11-19T10:00:00+00:00", "v": 5, "vt": "2026-11-19T10:30:00+00:00"},
                {"id": "2", "handle": "LFC", "at": "2026-11-19T09:00:00+00:00"},
                {"id": "3", "handle": "FoxNews", "at": "2026-11-19T08:00:00+00:00"}]
        asked = []

        def fake(url):
            asked.append(url)
            return {"tweet": {"views": 777000, "likes": 9000, "retweets": 800, "possibly_sensitive": url.endswith("/3")}}
        from unittest import mock
        with mock.patch.object(xy.time, "sleep"):
            out = xy.refresh(rows, now, fake)
        self.assertEqual(asked[0], "https://api.fxtwitter.com/LFC/status/2", "sayı olmayan sətir əvvəl")
        self.assertEqual([r["id"] for r in out], ["1", "2"], "X sonradan ağır kadr nişanı qoyubsa sətir silinir")
        self.assertEqual((out[1]["v"], out[1]["l"], out[1]["rp"]), (777000, 9000, 800))
        self.assertLessEqual(xy.REFRESH_PER_RUN, 60, "iş 30 dəqiqəyə sığır")


class LateEveningTest(unittest.TestCase):
    def test_no_writing_after_the_last_slot(self):
        import tempfile
        from unittest import mock
        late = datetime.datetime(2026, 11, 19, 19, 30, tzinfo=datetime.timezone.utc)   # Bakı 23:30

        class FakeDT(datetime.datetime):
            @classmethod
            def now(cls, tz=None):
                return late

        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            (root / "oz_x.json").write_text('{"v": 1, "items": []}\n', encoding="utf-8")
            with mock.patch.object(xy, "ROOT", root), mock.patch.object(xy.datetime, "datetime", FakeDT), \
                 mock.patch.object(xy, "collect", return_value=([xy.candidate("GalatasaraySK", post(), set(), NOW)], [])), \
                 mock.patch.object(xy, "write", side_effect=AssertionError("gec saatda xəbər yazılmamalıdır")), \
                 mock.patch.object(xy, "ask_gemini", return_value="[]"), \
                 mock.patch.dict(xy.os.environ, {"GEMINI_API_KEY": "k"}):
                self.assertEqual(xy.main(), 0)
            doc = json.loads((root / "oz_x.json").read_text(encoding="utf-8"))
            self.assertEqual(doc["items"], [], "gec saatda xəbər yoxdur; qısa video gecə də yığılır")

    def test_cron_every_20_minutes_news_only_in_the_day(self):
        wf = (ROOT / ".github" / "workflows" / "x-yazici.yml").read_text(encoding="utf-8")
        self.assertIn('cron: "5,25,45 * * * *"', wf, "qısa videolar gecə-gündüz 20 dəqiqədən bir (sahib: «daima təzələnsin»)")
        src = (ROOT / ".github" / "scripts" / "x_yazici.py").read_text(encoding="utf-8")
        self.assertEqual(src.count("baku.hour % 2 and baku.minute < 20"), 2, "xəbər və transfer saatda bir dəfə, 3 dəfə yox")
        self.assertLessEqual(xy.LAST_SLOT, "22:00")


class SourcesTest(unittest.TestCase):
    def test_owner_added_accounts_and_prompt_guards(self):
        for h in ("TamirveTadilat", "clashreport", "ConflictTR", "gusholderhaber", "Pars_Pluss", "avionot",
                  "Derinkuvvet", "gdhdijital", "ozetgechaber", "VoiceOfLevant"):
            self.assertIn(h, xy.xm.HESABLAR)
        for h in ("misvakcaps", "temmuz1919", "huseyinkanturk"):   # yumor və şəxsi şərh hesabları: sahib əlavə etmədi
            self.assertNotIn(h, xy.xm.HESABLAR)
        self.assertIn("Qan, meyit", xy.PROMPT, "ağır müharibə kadrı seçilmir")
        self.assertIn("fakt kimi yox", xy.PROMPT, "rəsmi olmayan hesabın xəbəri onun məlumatı kimi yazılır")
        c = xy.candidate("clashreport", post(author={"screen_name": "clashreport"}, text="Azerbaijan and Türkiye signed 2 deals."), set(), NOW)
        self.assertIsNone(c, "yeni hesabda da Azərbaycan mövzusu düşmür")
        PROMPT_OK = xy.PROMPT.format(n=3, items="- x")
        self.assertIn("ən çox 3", PROMPT_OK)


class ReelsPickTest(unittest.TestCase):
    def test_without_gemini_the_most_watched_go_without_a_caption(self):
        """Sahib 2026-11-23: «Geminidən başqa daha dayanıqlı bir yol tap pulsuz. … Alınmırsa izah lazım deyil.» Seçim namizədlərin
        sırasıdır (ən çox baxılan əvvəl, süzgəc candidate-də); sinfi hesabdan və mətndən."""
        from unittest import mock
        tamir = xy.candidate("TamirveTadilat", post(author={"screen_name": "TamirveTadilat"}, id="2123096874748186941"), set(), NOW)
        clash = xy.candidate("clashreport", post(author={"screen_name": "clashreport"}, id="2123096874748186942"), set(), NOW)
        self.assertTrue(tamir and clash)
        self.assertIn("at", tamir, "qısa video üçün paylaşımın vaxtı")
        with mock.patch.dict(xy.os.environ, {}, clear=True):
            self.assertEqual(xy.pick_reels([tamir, clash], 6), [tamir["id"], clash["id"]], "açar yoxdursa da seçim var")
        self.assertEqual((xy.REEL_META[tamir["id"]]["sinif"], xy.REEL_META[clash["id"]]["sinif"]), ("u", "h"))
        self.assertNotIn("c", xy.REEL_META[clash["id"]])
        with mock.patch.dict(xy.os.environ, {"GEMINI_API_KEY": "k"}), mock.patch.object(xy, "ask_gemini", return_value=""):
            self.assertEqual(xy.pick_reels([tamir, clash], 1), [tamir["id"]], "Gemini cavab verməyəndə də, sıra ilə")
        restore = xy.candidate("GalatasaraySK", post(id="2123096874748186943", text="How it's made: restoring a 1950s wooden boat by hand"), set(), NOW)
        self.assertEqual(xy.guess(restore), "u", "mətndən usta işi")
        with mock.patch.dict(xy.os.environ, {"GEMINI_API_KEY": "k"}), \
             mock.patch.object(xy, "ask_gemini", return_value='["2123096874748186942", "999", "2123096874748186942"]'):
            self.assertEqual(xy.pick_reels([tamir, clash], 6), [clash["id"]], "Gemini yalnız namizədlərdən, təkrarsız")
        self.assertGreaterEqual(xy.REELS_PER_RUN * 72 // 2, 100, "72 işin yarısı belə işləsə gündə ≥100 yeni video (sahib)")
        self.assertGreaterEqual(xy.xm.REELS_MAX, 1000, "sahib 2026-11-22: «video sayı 1000 olsun»")
        self.assertIn("izah", xy.REELS_PROMPT, "sahib 2026-11-22: «mənası başa düşülməyən videolar olmasın» — qısa izah")

    def test_war_videos_are_picked_but_never_gore(self):
        # Sahib 2026-11-22: «müharibələrə aid (rusiya ukrayna və sair) x də yayımlanır. deməli olar.»
        for prompt in (xy.REELS_PROMPT, xy.PROMPT):
            self.assertIn("Rusiya–Ukrayna", prompt, "müharibə videoları seçilir")
            for bad in ("meyit", "yaralı", "edam", "işgəncə", "əsir görüntüsü", "insanın vurulduğu", "terror təbliğatı"):
                self.assertIn(bad, prompt.lower(), f"ağır kadr yenə seçilmir: {bad}")
        self.assertNotIn("müharibə və terror\ndöyüş səhnələri", xy.REELS_PROMPT)
        self.assertFalse(hasattr(xy, "REELS_SAFE"), "Gemini düşəndə heç bir video yazılmır (kadrı yoxlayan yoxdur)")


class VideolentSourcesTest(unittest.TestCase):
    def test_visual_accounts_added_and_risky_ones_left_out(self):
        for h in ("Rainmaker1973", "LaLiga", "premierleague", "aspor", "buitengebieden", "IGN", "NBA", "F1", "wonderofscience", "Olympics"):
            self.assertIn(h, xy.xm.HESABLAR)
        for h in ("TheFigen_", "Pirat_Nation", "ufc", "ClutchPoints", "CrazyClipsOnly", "FootballFunnys", "theScore", "NBATV", "Onedio"):
            self.assertNotIn(h, xy.xm.HESABLAR, "siyasət, mərc/kazino, qan riski və ya danışıq videosu")
        self.assertNotIn("REELS_SAFE", (ROOT / ".github" / "scripts" / "x_yazici.py").read_text(encoding="utf-8"), "izahsız ehtiyat yolu yoxdur")


class CraftSourcesTest(unittest.TestCase):
    """2026-11-23: lentin 11%-i usta işi idi (qayda 40%). FxTwitter yoxlaması: köhnə 11 usta hesabından 7 gündə yalnız 2-si video verirdi."""

    def test_live_craft_accounts_are_checked_every_run_dead_and_gambling_ones_are_gone(self):
        for h in ("Brand_Anuj", "pratikdunya", "muhendisIiktr"):
            self.assertIn(h, xy.xm.VIDEOLENT_HESABLAR)
            self.assertEqual(xy.xm.sinif({"handle": h}), "u")
        t0 = datetime.datetime(2026, 11, 23, tzinfo=datetime.timezone.utc)
        for k in range(4):
            part = xy.videolent_slice(t0 + datetime.timedelta(minutes=20 * k))
            for h in xy.xm.USTA_HESABLAR & set(xy.xm.VIDEOLENT_HESABLAR):
                self.assertIn(h, part, f"{h}: usta işi hesabı hər işdə yoxlanır")
            self.assertLessEqual(len(part), xy.VL_PER_RUN)
        for h in ("DIYcrafts", "5MinuteCrafts", "TroomTroom", "Homestead", "Woodworking"):
            self.assertNotIn(h, xy.xm.ADLAR, f"{h}: hesab yoxdur, yazmır və ya başqa işə keçib")
        self.assertNotIn("CrazyClips_", xy.xm.VIDEOLENT_HESABLAR, "öz videolarında kazino (Roobet) reklamı, 2026-11-20–22: yeni videosu götürülmür")
        self.assertFalse(xy.xm.onde("CrazyClips_"))
        row = {"id": "2124216277753287001", "handle": "CrazyClips_", "post": "https://x.com/CrazyClips_/status/2124216277753287001",
               "video": "https://video.twimg.com/amplify_video/2124216277753287001/vid/avc1/480x852/a.mp4", "poster": "https://pbs.twimg.com/a.jpg",
               "w": 720, "h": 1280, "at": "2026-11-22T23:00:00+00:00", "src": ["Wild clip"], "c": "Gözlənilməz və maraqlı an", "sinif": "h"}
        self.assertIsNone(xy.xm.reel_check(row), "növbədəki köhnə sətir yoxlamadan keçir")
        self.assertEqual(xy.xm.keep_reels([row], t0), [], "yazıcı onu növbədən silir")

    def test_event_and_political_backstage_sources_with_the_most_views(self):
        """Sahib 2026-11-23: «siyasət arxa qapı videoları maraqlı hadisə videoları yoxdur … ən çox baxılan videolar olsun»."""
        q = xy.xm.VIDEOLENT_QRUPLAR["xeber"]
        for h in ("pusholder", "bpthaber", "sentdefender", "OSINTtechnical", "ZelenskyyUa", "atrupar", "Acyn", "BBCPolitics", "visegrad24", "WhiteHouse"):
            self.assertIn(h, q)
            self.assertEqual(xy.xm.movzu(h), "xeber")
        part = xy.videolent_slice(datetime.datetime(2026, 11, 23, tzinfo=datetime.timezone.utc))
        for h in ("pusholder", "bpthaber", "sentdefender"):
            self.assertIn(h, part, f"{h}: hadisə anı, hər işdə yoxlanır")
        for h in ("DailyLoud", "Megatron_ron", "dom_lucre", "WallStreetApes", "RT_com", "SputnikInt"):
            self.assertNotIn(h, xy.xm.ADLAR, f"{h}: mərc reklamı, təbliğat və ya nifrət")

    def test_viral_turkish_news_accounts_from_the_owners_screenshots_feed_only_the_videolent(self):
        """Sahib 2026-11-24: «bu kimi həm xəbər tipli, həm də digər çox maraqlı videolar olan hesablardan istifadə etməyi təmin et»."""
        q = xy.xm.VIDEOLENT_QRUPLAR["xeber"]
        for h in ("GagaHaberTR", "HaberKupur", "tirajnews", "thshaber", "Parasizceo"):
            self.assertIn(h, q)
            self.assertEqual(xy.xm.movzu(h), "xeber")
            self.assertNotIn(h, xy.xm.HESABLAR, "başqasının videosunu yayır: xəbər yazılmır, Videolentdə qısa izahla")
            self.assertFalse(xy.xm.onde(h), "baxışı azdır, seçimdə baxışla yarışır")
        self.assertNotIn("CrazyClipsOnly", xy.xm.ADLAR, "CrazyClips_ kimi kazino reklamı")
        seen = set()
        t0 = datetime.datetime(2026, 11, 24, tzinfo=datetime.timezone.utc)
        for k in range(12):
            seen.update(xy.videolent_slice(t0 + datetime.timedelta(minutes=20 * k)))
        self.assertTrue({"GagaHaberTR", "HaberKupur", "tirajnews", "thshaber", "Parasizceo"} <= seen, "4 saatda hər biri yoxlanır")

    def test_most_watched_directions_from_instagram_applied_to_x(self):
        """Sahib 2026-11-26: «instagramda müəyyən etdiyimiz çox baxılan istiqamətlərini X ə tətbiq et» (docs/x-yazici.md, 2026-11-26)."""
        q = xy.xm.VIDEOLENT_QRUPLAR
        # Ekstremal hava hesabları eyni gün «tebiet»-dən «xeber»-ə köçüb (sahib: «ekstremal hadisələrə də»; «tebiet» sosial videoya düşmür).
        added = {"xeber": ("bosunatiklama", "darkwebhaber", "ntv", "BNONews", "ScooterCasterNY", "TheInsiderPaper", "ABC",
                           "HavaForum", "US_Stormwatch", "RyanHallYall", "MaxVelocityWX"), "kino": ("TMZ", "PopBase", "PopCrave"),
                 "maraqli": ("FearedBuck",), "texnika": ("SawyerMerritt",)}
        for m, hs in added.items():
            for h in hs:
                self.assertIn(h, q[m])
                self.assertEqual(xy.xm.movzu(h), m)
                self.assertNotIn(h, xy.xm.HESABLAR, "yalnız Videolent: xəbər yazılmır")
        self.assertTrue(xy.xm.onde("TMZ") and xy.xm.onde("SawyerMerritt"), "median 223 və 200 min baxış")
        part = xy.videolent_slice(datetime.datetime(2026, 11, 26, tzinfo=datetime.timezone.utc))
        self.assertTrue({"TMZ", "SawyerMerritt"} <= set(part))
        self.assertLessEqual(len(part), xy.VL_PER_RUN)
        # treyler, tok-şou, oyun yayımı, dava kadrı, uydurma heyvan hekayəsi: rəqəmlə keçsə də qoşulmayıb
        for h in ("DiscussingFilm", "FilmUpdates", "CultureCrave", "FallonTonight", "etnow", "FutbolArena", "Gabriele_Corno",
                  "NYScanner", "ViralNewsNYC", "DramaAlert"):
            self.assertNotIn(h, xy.xm.ADLAR, h)

    def test_ai_fakes_and_unverified_sensations_are_never_picked(self):
        """Sahib 2026-11-24: göndərdiyi 20 videonun 7-si süni intellekt işi və ya doğrulanmamış iddia idi."""
        for p in (xy.PROMPT.format(n=3, items="- x"), xy.REELS_PROMPT.format(n=12, items="- x")):
            self.assertIn("Süni intellektlə hazırlanmış", p)
            self.assertIn("Doğrulanmamış sensasiya", p)
            self.assertNotIn("{saxta}", p)


class TransferCandidateTest(unittest.TestCase):
    def test_transfer_posts_without_video(self):
        p = post(id="2123096874748186951", author={"screen_name": "FabrizioRomano"}, media={"photos": [{"url": "https://pbs.twimg.com/media/x.jpg"}]},
                 text="Here we go! Tchouameni signs new deal at Real Madrid until June 2030.")
        c = xy.transfer_candidate("FabrizioRomano", p, set(), NOW)
        self.assertEqual((c["poster"], c["handle"]), ("https://pbs.twimg.com/media/x.jpg", "FabrizioRomano"))
        self.assertNotIn("video", c, "video tələb olunmur")
        for bad in (post(id="2123096874748186952", author={"screen_name": "FabrizioRomano"}, text="Great atmosphere at the stadium tonight with fans."),
                    post(id="2123096874748186953", author={"screen_name": "FabrizioRomano"}, text="Qarabağ signs a new striker, here we go."),
                    post(id="2123096874748186954", author={"screen_name": "FabrizioRomano"}, text="Here we go deal done.", reposted_by={"screen_name": "x"})):
            self.assertIsNone(xy.transfer_candidate("FabrizioRomano", bad, set(), NOW), bad["text"])
        self.assertIsNone(xy.transfer_candidate("GalatasaraySK", post(text="Transfer deal agreed with new striker."), set(), NOW), "yalnız transfer hesabları")
        self.assertIn("transfer", xy.TRANSFER_PROMPT.format(n=3, items="- x"))


class WorkflowTest(unittest.TestCase):
    def test_workflow_writes_only_the_queue_to_the_x_novbe_branch_and_keeps_the_key_in_env(self):
        """Sahib, 2026-11-27 («bu təklifini daha dərindən araşdır … tap və düzəlt»): növbə yalnız x-novbe budağına, main-ə heç nə.
        Budaq tarixçəsizdir (live, arxiv, video-arxiv kimi): valideynsiz commit, yalnız oxunan uca qarşı --force-with-lease.
        İş axınının addımlarının özü tests/test_x_novbe.py-da yerli repo ilə işlədilir."""
        wf = (ROOT / ".github" / "workflows" / "x-yazici.yml").read_text(encoding="utf-8")
        self.assertIn("contents: write", wf)
        self.assertIn("\n  NOVBE: x-novbe ", wf)
        code = "\n".join(l for l in wf.splitlines() if not l.lstrip().startswith("#"))
        pushes = re.findall(r"git push[^\n]*", code)
        self.assertEqual(pushes, ['git push -q origin "$commit:refs/heads/$NOVBE"; then',
                                  'git push -q --force-with-lease="refs/heads/$NOVBE:$tip" origin "$commit:refs/heads/$NOVBE" && exit 0'],
                         "yalnız x-novbe budağına: ilk yaradılış --force-suz, sonra yalnız oxunan uca qarşı lease")
        self.assertNotRegex(code, r"--force(?!-with-lease=\"refs/heads/\$NOVBE:\$tip\")|\s-f\s|push[^\n]*\s\+", "lease-siz --force yoxdur")
        self.assertNotRegex(code, r"HEAD:main|refs/heads/main|origin main|:main\b", "main-ə heç nə yazılmır")
        self.assertNotRegex(code, r"git add|git commit |pull --rebase|worktree", "iş qovluğu commit olunmur: budağa yalnız qurulan ağac gedir")
        # «yalnız oz_x.json»: hər iki commit-in ağacında tək fayl; valideynsiz (commit-tree -p yoxdur)
        self.assertEqual(re.findall(r"tree=[^\n]*", code), ["tree=\"$(printf '100644 blob %s\\toz_x.json\\n' \"$blob\" | git mktree)\""] * 2)
        self.assertEqual(re.findall(r"blob=[^\n]*", code), ['blob="$(git hash-object -w oz_x.json)"'] * 2)
        self.assertEqual(len(re.findall(r"git commit-tree \"\$tree\" -m ", code)), 2)
        self.assertNotIn("commit-tree -p", code)
        self.assertIn("git config user.name 8ulduz-bot", wf, "commit-tree üçün ad")
        # budaq yoxdursa (ls-remote 2) main-in nüsxəsi ilə yaranır, başqa xətada iş dayanır; uc yadda saxlanır; yazıcı budağın nüsxəsini oxuyur
        self.assertRegex(code, r'tip="\$\(git ls-remote --exit-code --heads origin "refs/heads/\$NOVBE"\)" \|\| code=\$\?[\s\S]*"\$code" = 2[\s\S]*'
                               r'git hash-object -w oz_x\.json[\s\S]*elif \[ "\$code" != 0 \]; then\n\s+echo "::error::[^\n]*"; exit 1\n\s+fi\n')
        self.assertLess(code.index('printf \'%s\\n\' "$tip" > "$RUNNER_TEMP/novbe.sha"'), code.index('tip="$(cat "$RUNNER_TEMP/novbe.sha")"'))
        self.assertLess(code.index('cp "$RUNNER_TEMP/novbe.json" oz_x.json'), code.index("run: python -u .github/scripts/x_yazici.py"))
        push = code[code.index("run: python -u .github/scripts/x_yazici.py"):]
        self.assertLess(push.index("json.load"), push.index("git push"), "JSON push-dan əvvəl yoxlanır")
        self.assertRegex(push, r'if \[ -n "\$now" \] && \[ "\$now" != "\$tip" \]; then\n\s+echo "x-novbe bu iş oxuyandan sonra dəyişib[^\n]*"\n\s+exit 0\n',
                         "budaq irəli gedibsə heç nə yazılmır, iş uğurla bitir")
        self.assertNotIn("OZ_DERC", wf)
        self.assertNotIn("echo \"$ANTHROPIC_API_KEY", wf)
        self.assertIn("GEMINI_API_KEY: ${{ secrets.GEMINI_API_KEY }}", wf)
        src = (ROOT / ".github" / "scripts" / "x_yazici.py").read_text(encoding="utf-8")
        self.assertIn('"x-goog-api-key": key', src, "açar başlıqda gedir")
        self.assertNotIn("?key=", src, "açar ünvana (loqa) düşmür")


class AiHesablarTest(unittest.TestCase):
    """Koordinator, 2026-11-29 (sahibin «yalnız real video» qaydası): süni intellekt kuratorları siyahıda qalır, amma videosu yalnız
    Gemini seçib izah yazanda götürülür; Gemini-siz yolda ötürülür. Yoxlama: bu tip hesabların son 11 video postu qaydalı süzgəcdən
    keçirdi (reklam, süni qısa film)."""

    @staticmethod
    def row(handle, ident="2124216277753287001", **kw):
        return {"id": ident, "handle": handle, "post": f"https://x.com/{handle}/status/{ident}",
                "video": f"https://video.twimg.com/amplify_video/{ident}/vid/avc1/720x1280/a.mp4", "poster": "https://pbs.twimg.com/a.jpg",
                "w": 720, "h": 1280, "at": "2026-11-29T10:00:00+00:00", "src": ["Wait for it. It's hilarious 😂"], **kw}

    def test_ai_curators_need_gemini_ordinary_accounts_do_not(self):
        self.assertEqual(xy.xm.AI_HESABLAR, {"minchoi", "ai_for_success", "MattVidPro", "dr_cintas"})
        for h in xy.xm.AI_HESABLAR:
            self.assertIn(h, xy.xm.VIDEOLENT_HESABLAR, "siyahıda qalır")
            self.assertTrue(xy.xm.ai_hesab(h) and xy.xm.ai_hesab(h.upper()))
            self.assertRegex(xy.xm.reel_check(self.row(h)) or "", "süni intellekt", f"{h}: Gemini-siz (izahsız) keçmir")
            self.assertIsNone(xy.xm.reel_check(self.row(h, c="Robot evdə qab yuyur")), f"{h}: Gemini seçib izah yazanda keçir")
        self.assertIsNone(xy.xm.reel_check(self.row("FormulaDrift")), "adi hesab izahsız da keçir")
        for h in ("pika_labs", "LumaLabsAI"):
            self.assertNotIn(h, xy.xm.ADLAR, "video generatorunun vitrini (reklam, süni film) çıxarılıb")

    def test_without_gemini_the_ai_curators_are_not_picked(self):
        from unittest import mock
        cands = [{"id": "1", "handle": "dr_cintas", "src": ["AI demo"], "_views": 900000},
                 {"id": "2", "handle": "FormulaDrift", "src": ["Drift battle"], "_views": 5000}]
        with mock.patch.dict(xy.os.environ, {"GEMINI_API_KEY": ""}):
            self.assertEqual(xy.pick_reels(cands, 5), ["2"], "Gemini-siz: süni intellekt kuratoru seçilmir, adi hesab seçilir")


if __name__ == "__main__":
    unittest.main()


class VideolentTenfoldTest(unittest.TestCase):
    """Sahib, 2026-11-19: «maraqlı video mənbəyini 10 qat artır. video axını tiktok kimi olsun»."""

    def test_many_reel_only_sources_rotate_through_runs(self):
        hs = list(xy.xm.VIDEOLENT_HESABLAR)
        self.assertGreaterEqual(len(hs), 150, "Videolent mənbələri əvvəlkinin (~30) bir neçə qatı")
        self.assertFalse(set(hs) & set(xy.xm.HESABLAR), "Videolent hesabları xəbər hesablarından ayrıdır")
        seen = set()
        t0 = datetime.datetime(2026, 11, 20, tzinfo=datetime.timezone.utc)
        per = xy.VL_PER_RUN // len(xy.xm.VIDEOLENT_QRUPLAR)
        for k in range(2 * (max(map(len, xy.xm.VIDEOLENT_QRUPLAR.values())) // per + 2)):   # birinci dərəcəli mənbələr hər işdə, qalanı bir az yavaş dövr edir
            part = xy.videolent_slice(t0 + datetime.timedelta(minutes=20 * k))
            self.assertLessEqual(len(part), xy.VL_PER_RUN)
            seen.update(part)
        self.assertEqual(seen, set(hs), "bir neçə saatda hər hesab yoxlanır")

    def test_reel_only_rows_pass_the_reel_check_but_never_become_news(self):
        h = next(iter(xy.xm.VIDEOLENT_HESABLAR))
        row = {"id": "2123096874748186941", "handle": h, "post": f"https://x.com/{h}/status/2123096874748186941",
               "video": "https://video.twimg.com/ext_tw_video/1/pu/vid/720x1280/a.mp4", "poster": "https://pbs.twimg.com/a.jpg",
               "w": 720, "h": 1280, "at": "2026-11-19T10:00:00+00:00", "src": ["Amazing goal from the halfway line"]}
        self.assertIsNone(xy.xm.reel_check(row))
        news = {**row, "kind": "x-maraqli", "date": "2026-11-19", "slot": "12:00", "title": "Başlıq", "lead": "Giriş", "body": ["Mətn"]}
        self.assertTrue(xy.xm.check(news), "Videolent hesabından xəbər keçmir")
        src = (ROOT / ".github" / "scripts" / "x_yazici.py").read_text(encoding="utf-8")
        self.assertIn('[c for c in cands if not c.get("reel_only")][:MAX_CANDIDATES]', src)

    def test_each_run_spreads_videos_over_topics(self):
        """Sahib: «videoların əksəriyyəti futboldur. belə olmasın proporsional olsun müxtəlif mövzular»."""
        q = xy.xm.VIDEOLENT_QRUPLAR
        for m in ("idman", "tebiet", "elm", "texnika", "yemek", "oyun", "kino", "maraqli"):
            self.assertGreaterEqual(len(q[m]), 40, f"{m}: hər mövzuda çoxlu mənbə")
        self.assertLess(len(q["idman"]) / len(xy.xm.VIDEOLENT_HESABLAR), 0.35, "idman mənbələrin üçdə birindən azdır")
        self.assertGreaterEqual(len(xy.xm.VIDEOLENT_HESABLAR), 1000, "sahib: «1000 olsun»")
        sport = [{"id": str(i), "handle": h} for i, h in enumerate(list(q["idman"])[:10])]
        other = [{"id": f"9{i}", "handle": h} for i, h in enumerate([next(iter(q["tebiet"])), next(iter(q["elm"])), next(iter(q["kino"]))])]
        got = xy.by_topic(sport + other, lambda c: c["handle"], 4)
        self.assertEqual([xy.xm.movzu(c["handle"]) for c in got], ["idman", "tebiet", "elm", "kino"], "bir işdə mövzular növbə ilə")
        part = xy.videolent_slice(datetime.datetime(2026, 11, 20, tzinfo=datetime.timezone.utc))
        self.assertGreaterEqual(len({xy.xm.movzu(h) for h in part}), 8, "hər iş bütün mövzulardan hesab yoxlayır")
        self.assertIn("MÜXTƏLİF", xy.REELS_PROMPT)
        self.assertIn("erotik", xy.REELS_PROMPT)


class RetryPassTest(unittest.TestCase):
    def test_rate_limited_videolent_accounts_are_asked_once_more_slowly(self):
        """Sahib 2026-11-20 («tiktokdan geri qalmasın»): həddə düşən Videolent hesabı keçidin sonunda bir dəfə də soruşulur."""
        from unittest import mock
        vl = ["SmithsonianZoo", "VisitNorway", "visitlondon"]
        seen = {}

        def fake(url):
            h = url.split("/profile/")[1].split("/")[0]
            seen[h] = seen.get(h, 0) + 1
            if h in xy.xm.HESABLAR or (h != "visitlondon" and seen[h] == 1):
                raise OSError("404")
            return {"results": []}

        sleeps = []
        with mock.patch.object(xy, "videolent_slice", return_value=vl), mock.patch.object(xy, "fetch_json", fake), \
             mock.patch.object(xy.time, "sleep", sleeps.append):
            _, failed = xy.collect(set(), NOW)
        self.assertEqual([seen[h] for h in vl], [2, 2, 1], "düşən Videolent hesabı ikinci dəfə, alınan bir dəfə")
        self.assertTrue(all(seen[h] == 2 for h in xy.xm.HESABLAR), "xəbər hesabı əvvəlki kimi iki cəhd")
        self.assertIn(xy.RETRY_PAUSE, sleeps)
        self.assertFalse(any(f.startswith(("SmithsonianZoo", "VisitNorway")) for f in failed), "ikinci cəhddə alınan düşmüş sayılmır")
        self.assertLessEqual(xy.RETRY_BUDGET, 10 * 60, "iş 20 dəqiqəlik limitə sığır")


class VideolentOndeTest(unittest.TestCase):
    """Sahib 2026-11-20: «1-ci dərəcədə maraqlı hadisələr olan videoları olan mənbələr tap, onlara üstünlük ver»."""

    def test_first_degree_sources_are_known_checked_every_run_and_ranked_first(self):
        onde = xy.xm.VIDEOLENT_ONDE
        self.assertGreaterEqual(len(onde), 15)
        for h in onde:
            self.assertIn(h, xy.xm.ADLAR, f"{h}: hesab cədvəldədir")
            self.assertTrue(xy.xm.onde(h.lower()))
        self.assertFalse(xy.xm.onde("UMG"))
        reel_only = [h for h in onde if h in xy.xm.VIDEOLENT_HESABLAR]
        t0 = datetime.datetime(2026, 11, 20, tzinfo=datetime.timezone.utc)
        for k in range(5):
            part = xy.videolent_slice(t0 + datetime.timedelta(minutes=20 * k))
            self.assertTrue(set(reel_only) <= set(part), "birinci dərəcəli mənbələr hər işdə yoxlanır")
            self.assertEqual(len(part), len(set(part)), "hesab bir işdə iki dəfə soruşulmur")
            self.assertLessEqual(len(part), xy.VL_PER_RUN)
        self.assertIn("birinci dərəcəli", xy.REELS_PROMPT)
        self.assertIn("baxış", xy.REELS_PROMPT)
        src = (ROOT / ".github" / "scripts" / "x_yazici.py").read_text(encoding="utf-8")
        # sahib 2026-11-23: «ən çox baxılan videolar olsun» — sıra baxış sürətidir, birinci dərəcəli mənbə 1,5 qat önədir
        self.assertIn('key=lambda c: -heat(c, now) * (1.5 if xm.onde(c["handle"]) else 1)', src)
        self.assertIn('"_score": likes + reposts * 3 + views // 100', src, "baxış sayı xəbər seçiminin xalına da daxildir")
        now = datetime.datetime(2026, 11, 19, 12, 0, tzinfo=datetime.timezone.utc)
        c = lambda v, h: {"_views": v, "_likes": 0, "_reposts": 0, "at": (now - datetime.timedelta(hours=h)).isoformat()}
        self.assertGreater(xy.heat(c(200000, 2), now), xy.heat(c(300000, 20), now), "2 saatda 200 min 20 saatda 300 mindən isti")
        self.assertGreater(xy.heat(c(2000000, 20), now), xy.heat(c(100000, 1), now), "amma 2 milyon 100 mindən")


class SixtyFortyTest(unittest.TestCase):
    """Sahib 2026-11-22: «videoların 60%-i … hadisələr …, Təmir-tadilatdakı videolar bənzəri videolar (çox fərqli mövzularda) təşkil
    etsin. Mənası başa düşülməyən videolar olmasın»."""

    def setUp(self):
        xy.REEL_META.clear()
        self.addCleanup(xy.REEL_META.clear)

    def test_gemini_gives_class_and_caption_old_answers_still_work(self):
        from unittest import mock
        tamir = xy.candidate("TamirveTadilat", post(author={"screen_name": "TamirveTadilat"}, id="2123096874748186941"), set(), NOW)
        gs = xy.candidate("GalatasaraySK", post(id="2123096874748186942"), set(), NOW)
        answer = json.dumps([{"id": "2123096874748186941", "s": "usta", "c": "  Usta qırılmış plastik borunu   lehimlə bərpa edir  "},
                             {"id": "2123096874748186942", "s": "hadise", "c": "Qalatasaray futbolçuları yeni mövsümün ilk məşqində"},
                             {"id": "999", "s": "usta", "c": "Namizəd deyil"}], ensure_ascii=False)
        with mock.patch.dict(xy.os.environ, {"GEMINI_API_KEY": "k"}), mock.patch.object(xy, "ask_gemini", return_value=answer):
            self.assertEqual(xy.pick_reels([tamir, gs], 6), [tamir["id"], gs["id"]])
        self.assertEqual(xy.REEL_META[tamir["id"]], {"sinif": "u", "c": "Usta qırılmış plastik borunu lehimlə bərpa edir"})
        self.assertEqual(xy.REEL_META[gs["id"]]["sinif"], "h")
        with mock.patch.dict(xy.os.environ, {"GEMINI_API_KEY": "k"}), mock.patch.object(xy, "ask_gemini", return_value='["2123096874748186942"]'):
            self.assertEqual(xy.pick_reels([tamir, gs], 6), [gs["id"]], "köhnə biçim (yalnız id) də oxunur")
        for word in ("hadise", "usta", "60%", "40%", "Tamir & Tadilat", "xilasetmə", "yolsuzluq", "kadr arxası", "Ermənistan", "özünə qəsd"):
            self.assertIn(word, xy.REELS_PROMPT, word)
        self.assertIn('[{"id": "<id>"', xy.REELS_PROMPT.format(n=3, items="- x"), "JSON nümunəsi format-dan sağ çıxır")

    def test_caption_is_one_short_line(self):
        self.assertEqual(xy.izah('«Robot  itin\nyeni modeli»'), "Robot itin yeni modeli")
        long = xy.izah("söz " * 60)
        self.assertLessEqual(len(long), xy.xm.IZAH_LEN[1])
        self.assertTrue(long.endswith("…"))
        self.assertEqual(xy.izah(None), "")

    def test_each_run_takes_sixty_percent_events_forty_percent_craft(self):
        q = xy.xm.VIDEOLENT_QRUPLAR
        hs = [list(q[m])[:6] for m in ("tebiet", "elm", "texnika", "yemek", "kino", "maraqli")]
        ids, handle = [], {}
        for k, group in enumerate(hs):
            for j, h in enumerate(group):
                pid = f"{k}{j}"
                ids.append(pid)
                handle[pid] = h
                xy.REEL_META[pid] = {"sinif": "u" if j % 2 else "h"}
        got = xy.split_reels(ids, handle.get, 12)
        self.assertEqual(len(got), 12)
        self.assertEqual(sum(xy.REEL_META[i]["sinif"] == "u" for i in got), round(12 * xy.xm.USTA_PAY), "12-dən 5-i usta işi")
        self.assertEqual(xy.xm.USTA_PAY, 0.4)
        only_h = [i for i in ids if xy.REEL_META[i]["sinif"] == "h"]
        self.assertEqual(len(xy.split_reels(only_h, handle.get, 12)), 12, "usta işi çatmasa yer hadisə ilə dolur")
        self.assertEqual(xy.xm.sinif({"handle": "TamirveTadilat"}), "u", "Gemini sinif verməyibsə hesabın əsas sinfi")
        self.assertEqual(xy.xm.sinif({"handle": "CollinRugg"}), "h")

    def test_news_and_backstage_sources_exist_and_stay_apart_from_news_writing(self):
        q = xy.xm.VIDEOLENT_QRUPLAR
        self.assertIn("xeber", q)
        for h in ("CollinRugg", "FoxNews", "AP", "Breaking911", "EmmanuelMacron"):
            self.assertIn(h, q["xeber"])
            self.assertNotIn(h, xy.xm.HESABLAR, "bu hesablardan xəbər yazılmır, yalnız video")
        for h in ("ufc", "baykartech", "TUSAS_TR"):
            self.assertIn(h, xy.xm.VIDEOLENT_HESABLAR)
        src = (ROOT / ".github" / "scripts" / "x_yazici.py").read_text(encoding="utf-8")
        self.assertIn("picked = [i for i in pick_reels(pool, REELS_PER_RUN * 3)", src)
        self.assertIn("split_reels(picked, lambda i: by_id[i][\"handle\"], REELS_PER_RUN)", src)
        self.assertIn('for k in ("c", *DILLER):\n            if k in row and xm.izah_check(row[k]) and not xm.forbidden_topic(row[k])', src,
                      "biçimi pis izah düşür, video qalır (azərbaycanca, rusca, ingiliscə)")


class GeminiDownTest(unittest.TestCase):
    """2026-11-22: 04:25 UTC-dən model siyahısı HTTP xətası verirdi, Gemini heç çağırılmırdı; ehtiyat yolu xəbər hesablarının
    videolarını yoxlamadan, izahsız lentə saldı."""

    def test_known_models_are_tried_when_the_list_fails(self):
        from unittest import mock
        asked = []

        def fake(req, timeout=0):
            asked.append(req.full_url)
            raise OSError("şəbəkə")
        with mock.patch.object(xy, "_safe_models", return_value=[]), mock.patch.object(xy, "GEMINI_MODEL", ""), \
             mock.patch.object(xy.urllib.request, "urlopen", fake):
            self.assertEqual(xy.ask_gemini("x", "k"), "")
        self.assertTrue(asked, "siyahı boş olsa da Gemini çağırılır")
        # 2026-12-03-dən lite əvvəldir (X_LITE; tests/test_x_gemini_pay.py): bilinən lite, sonra bilinən flash.
        self.assertIn(xy.LITE_MODELS[0] + ":generateContent", asked[0])
        self.assertTrue(any(xy.FALLBACK_MODELS[0] + ":generateContent" in u for u in asked), asked)

    def test_news_videos_never_go_without_gemini(self):
        from unittest import mock
        h = next(iter(xy.xm.VIDEOLENT_QRUPLAR["xeber"]))
        news = xy.candidate(h, post(author={"screen_name": h}, id="2123096874748186943"), set(), NOW, xy.REEL_WINDOW)
        news["reel_only"] = True
        tamir = xy.candidate("TamirveTadilat", post(author={"screen_name": "TamirveTadilat"}, id="2123096874748186941"), set(), NOW)
        with mock.patch.dict(xy.os.environ, {}, clear=True):
            self.assertEqual(xy.pick_reels([news, tamir], 6), [news["id"], tamir["id"]], "xəbər və hadisə videosu Gemini-siz də gedir (sahib 2026-11-23)")


class ReelAnswerTest(unittest.TestCase):
    """2026-11-22: yeni açarla ilk işdə Gemini cavab verdi, amma video siyahısı oxunmadı — 36 video × izah 4000 token həddinə sığmadı."""

    def setUp(self):
        xy.REEL_META.clear()
        self.addCleanup(xy.REEL_META.clear)

    def test_reel_choice_asks_with_a_wide_limit_and_the_limit_is_sent(self):
        import contextlib
        import io
        from unittest import mock
        seen = {}
        tamir = xy.candidate("TamirveTadilat", post(author={"screen_name": "TamirveTadilat"}, id="2123096874748186941"), set(), NOW)

        def fake_ask(prompt, key, max_tokens=4000, lite=False):
            seen["max"], seen["lite"] = max_tokens, lite
            return "[]"
        with mock.patch.dict(xy.os.environ, {"GEMINI_API_KEY": "k"}), mock.patch.object(xy, "ask_gemini", fake_ask):
            self.assertEqual(xy.pick_reels([tamir], 36), [])
        self.assertGreaterEqual(seen["max"], 12000, "36 video × Azərbaycanca izah")
        self.assertTrue(seen["lite"], "flash kvotası bitəndə qısa video üçün «lite» da sınanır")

        sent = {}

        def fake_urlopen(req, timeout=None):
            sent.update(json.loads(req.data))
            return io.BytesIO(json.dumps({"candidates": [{"finishReason": "MAX_TOKENS",
                                                          "content": {"parts": [{"text": '[{"id": "1"}'}]}}]}).encode("utf-8"))
        out = io.StringIO()
        with mock.patch.object(xy, "_safe_models", return_value=["ok-flash"]), mock.patch.object(xy, "GEMINI_MODEL", ""), \
             mock.patch.object(xy.urllib.request, "urlopen", fake_urlopen), contextlib.redirect_stdout(out):
            self.assertEqual(xy.ask_gemini("p", "k", xy.REELS_TOKENS), '[{"id": "1"}')
        self.assertEqual(sent["generationConfig"]["maxOutputTokens"], xy.REELS_TOKENS)
        self.assertIn("MAX_TOKENS", out.getvalue(), "kəsilmiş cavab jurnalda görünür")

    def test_the_azerbaijan_weights_travel_in_the_queue_file(self):
        """Sahib 2026-12-01 («Dünyada çox izlənənlə Azərbaycanda çox izlənən fərqlidir»): az-maraq.cjs-in cədvəli növbə faylının «az»
        açarına köçür — saytın lenti bal əmsalını oradan hesablayır, xəbər axını heç nə soruşmur."""
        import tempfile
        old = {"at": "2026-11-30T05:00:00Z", "m": {"idman": 1.3}}
        with tempfile.TemporaryDirectory() as d:
            f = pathlib.Path(d) / "az-maraq.json"
            env = {"AZ_MARAQ_FAYL": str(f)}
            self.assertEqual(xy.az_cedvel(old, env), old, "fayl yoxdur: əvvəlki cədvəl qalır")
            f.write_text("{pozuq", encoding="utf-8")
            self.assertEqual(xy.az_cedvel(old, env), old)
            for bad in ({"v": 2, "m": {"idman": 1}}, {"v": 1, "m": {}}, {"v": 1, "m": [1]}, [1]):
                f.write_text(json.dumps(bad), encoding="utf-8")
                self.assertEqual(xy.az_cedvel(old, env), old, repr(bad))
            f.write_text(json.dumps({"v": 1, "at": "2026-12-01T05:00:00Z", "gun": 7, "say": 120, "m": {"idman": 0.8, "kino": 1.6},
                                     "a": {"wwe": 0.6}, "ist": {"qeza": 1.9}, "istx": {"qeza": 2.1}, "tur": {"x": 0.7}, "y": {}}), encoding="utf-8")
            self.assertEqual(xy.az_cedvel(old, env), {"at": "2026-12-01T05:00:00Z", "m": {"idman": 0.8, "kino": 1.6}, "ist": {"qeza": 2.1}, "a": {"wwe": 0.6},
                              "mq": {"1": 0.000001, "2": 0.001, "3": 1.0, "4": 1000.0, "5": 1000000.0}},
                             "lentə lazım olan cədvəllər: mövzu, X istiqaməti (istx), hesab, yerli siqnal (boşdursa yazılmır), maraq pillələri")
            flat = xy.az_cedvel(old, {**env, "AZ_MARAQ_CEKI": "1,1,1,1,1"})
            self.assertEqual(set(flat["mq"].values()), {1.0}, "AZ_MARAQ_CEKI=1,1,1,1,1: maraq balı sıraya təsir etmir")
            for bad in ("1,2,3", "a,b,c,d,e", "0,1,1,1,1", "-1,1,1,1,1", ""):
                self.assertEqual(xy.az_cedvel(old, {**env, "AZ_MARAQ_CEKI": bad})["mq"]["5"], 1000000.0, bad)
            self.assertIsNone(xy.az_cedvel(old, {**env, "AZ_MARAQ": "0"}), "AZ_MARAQ=0: cədvəl silinir, əmsal yazılmır")
        src = (ROOT / ".github" / "scripts" / "x_yazici.py").read_text(encoding="utf-8")
        self.assertIn('**({"az": az} if az else {})', src, "cədvəl növbə faylı yazılanda itmir")
        self.assertIn('or az != doc.get("az")', src, "cədvəl dəyişəndə fayl yazılır")

    def test_the_interest_score_rides_in_the_same_request(self):
        """Koordinatorun qərarı (2026-12-01): məzmun siqnalı — «Azərbaycan tamaşaçısı üçün maraq 1–5 + qısa səbəb» video seçiminin
        öz sorğusunda (yeni sorğu yoxdur). Seçilən videonun balı sətrinə, növbədəki videoların balı «Qiymətləndir» siyahısı ilə."""
        from unittest import mock
        tamir = xy.candidate("TamirveTadilat", post(author={"screen_name": "TamirveTadilat"}, id="2123096874748186941"), set(), NOW)
        gs = xy.candidate("GalatasaraySK", post(id="2123096874748186942"), set(), NOW)
        queue = [{"id": "2127478102569668781", "handle": "sciencegirl", "v": 82385, "c": "Çində torpaqsız çiyələk yetişdirilən innovativ ferma."},
                 {"id": "2127000000000000002", "handle": "WWE", "v": 900000, "src": ["Raw highlights"]}]
        answer = json.dumps([
            {"id": tamir["id"], "s": "usta", "c": "Usta qırılmış plastik borunu lehimlə bərpa edir", "m": 4, "ms": "faydalı usta işi"},
            {"id": gs["id"], "s": "hadise", "c": "Qalatasaray futbolçuları məşqdə top oyunu oynayır", "m": "3", "ms": "  adi   məşq  "},
            {"id": "2127478102569668781", "m": 5, "ms": "kənd təsərrüfatında yenilik"},
            {"id": "2127000000000000002", "m": 2, "ms": "güləş şousu — uzaq mövzu"}], ensure_ascii=False)
        sent = []
        def fake(prompt, key, tokens, lite=False):
            sent.append(prompt)
            return answer
        xy.MARAQ_BAL.clear()
        xy.MARAQ_NOVBE[:] = queue
        try:
            with mock.patch.dict(xy.os.environ, {"GEMINI_API_KEY": "k"}), mock.patch.object(xy, "ask_gemini", side_effect=fake):
                self.assertEqual(xy.pick_reels([tamir, gs], 6), [tamir["id"], gs["id"]], "növbədəki videolar seçimə qatılmır")
                self.assertEqual(len(sent), 1, "bir sorğu: seçim və bal birlikdə")
                self.assertIn("cəmi 2 video, hamısı cavabda olmalıdır):\n- id 2127478102569668781, hesab", sent[0])
                self.assertIn("baxış 82385: Çində torpaqsız çiyələk", sent[0])
                self.assertIn("baxış 900000: Raw highlights", sent[0], "izahı olmayan sətirdə paylaşımın mətni")
                self.assertEqual(xy.MARAQ_BAL, {tamir["id"]: {"mb": 4, "ms": "faydalı usta işi"}, gs["id"]: {"mb": 3, "ms": "adi məşq"},
                                                "2127478102569668781": {"mb": 5, "ms": "kənd təsərrüfatında yenilik"},
                                                "2127000000000000002": {"mb": 2, "ms": "güləş şousu — uzaq mövzu"}})
                # Namizəd yoxdursa yalnız bal üçün sorğu getmir (kvota dəftərində say artmır).
                sent.clear()
                self.assertEqual(xy.pick_reels([], 6), [])
                self.assertEqual(sent, [])
        finally:
            xy.MARAQ_NOVBE[:] = []
            xy.MARAQ_BAL.clear()
        # Bal: yalnız 1–10 tam ədəd (MARAQ_V 4-dən, «mb»); səbəb 80 simvola qədər.
        for bad in ({"m": 0}, {"m": 11}, {"m": 3.5}, {"m": "çox"}, {"m": True}, {"m": None}, {}):
            self.assertEqual(xy.maraq_of(bad), {}, repr(bad))
        self.assertEqual(xy.maraq_of({"m": 5.0, "ms": "x" * 200}), {"mb": 5, "ms": "x" * 80})
        self.assertEqual(xy.maraq_of({"m": 2}), {"mb": 2})
        self.assertEqual(xy.maraq_of({"m": "10"}), {"mb": 10})

    def test_the_rating_queue_is_the_last_48_hours_unrated_most_viewed_first(self):
        t = lambda h: (NOW - datetime.timedelta(hours=h)).isoformat(timespec="seconds")
        rows = [{"id": "1", "at": t(5), "v": 100, "c": "a"}, {"id": "2", "at": t(5), "v": 900, "c": "b"}, {"id": "3", "at": t(5), "v": 500, "c": "c", "mq": 3},
                {"id": "4", "at": t(49), "v": 9999, "c": "d"}, {"id": "5", "at": t(5), "v": 700}, {"id": "6", "at": t(5), "src": ["mətn"]}, "pozuq"]
        self.assertEqual([r["id"] for r in xy.maraq_novbe(rows, NOW)], ["2", "1", "6", "3"],
                         "48 saatdan köhnə və mətnsiz sətir getmir; köhnə versiya ilə qiymətləndirilmiş (mv yoxdur) balsızlardan sonra")
        rows[2].update(mb=6, mv=xy.MARAQ_V)
        self.assertEqual([r["id"] for r in xy.maraq_novbe(rows, NOW)], ["2", "1", "6"], "bu versiya ilə qiymətləndirilmiş sətir bir də getmir")
        self.assertEqual([r["id"] for r in xy.maraq_novbe(rows, NOW, 1)], ["2"])
        self.assertLessEqual(xy.MARAQ_SAY, 80, "cavab REELS_TOKENS-ə sığsın")

    def test_the_rubric_names_the_owners_picks_the_weak_topics_and_the_rules(self):
        p = xy.REELS_PROMPT.format(n=12, items="- x")
        for word in ("lüks avtomobilin qəzası", "polis tərəfindən saxlanılması", "İslam və ərəb dili", "çiyələk", "çoban itinin",   # sahibin 5 seçimi
                     "WWE", "NBA", "beysbol",                                                                                       # bugünkü zəif X videoları
                     "Rusiyanın daxili mövzuları", "Türkiyənin daxili siyasəti", "sənədli kadrı ən çoxu 6",                       # sahibin qaydaları
                     "qəza", "ekstremal", "polis və cinayət", "insan hekayəsi", "tanınmış adam", "fırıldaq", "xarici futbol", "avto yarış",
                     "konsert", "Türkiyədən viral", "texnologiya", "şəhər və məişət", "hava hadisəsi", "ordu", "idmançının",        # 15 istiqamət
                     "MƏZMUNA bax", "iyirmi videodan biri", '"m": <1–10>, "ms": "<səbəb>"', "10–9 — sayt sahibinin seçdiyi videolara bənzəyən"):
            self.assertIn(word, p, word)
        self.assertNotIn("{maraq}", p)
        src = (ROOT / ".github" / "scripts" / "x_yazici.py").read_text(encoding="utf-8")
        self.assertIn("MARAQ_NOVBE[:] = [r for r in maraq_novbe(reels, now) if str(r.get(\"id\")) not in yeniden] if az else []", src,
                      "AZ_MARAQ=0: bal da soruşulmur; «yenidən yaz» siyahısındakı video «Qiymətləndir»ə düşmür")
        self.assertIn('or az != doc.get("az") or balli or duzelen or oxs or sahib != doc.get("sahib", {}):', src,
                      "yalnız bal, yenidən yazılan izah və ya oxşarlıq dəyişəndə də növbə faylı yazılır")
        self.assertIn('**({"sahib": sahib} if sahib else {})', src, "sahibin seçimlərinin vektorları növbə faylında qalır")
        self.assertEqual(src.count("ask_gemini(REELS_PROMPT"), 1, "bal üçün ayrıca sorğu yoxdur")
        # 2026-12-01, canlıda: model seçim etməyəndə və edəndə də «Qiymətləndir» siyahısını buraxdı (0/60), seçdiyi 10 videonun hamısına 4 verdi.
        self.assertNotIn("Uyğun video yoxdursa boş siyahı qaytar.", p, "boş seçim balları buraxmağa icazə deyil")
        for word in ("yalnız «Qiymətləndir» videolarının balları olur", "HƏR BİRİ üçün (heç birini\nburaxmadan)", "ƏKSƏRİYYƏTİ 5 və ya 6 alır"):
            self.assertIn(word, p, word)
        wf = (ROOT / ".github" / "workflows" / "x-yazici.yml").read_text(encoding="utf-8")
        self.assertIn("AZ_MARAQ_CEKI: ${{ vars.AZ_MARAQ_CEKI }}", wf, "sənəddəki tənzimləmə dəyişəni yazıcıya çatır")
        self.assertIn("AZ_MARAQ: ${{ vars.AZ_MARAQ }}", wf)
        self.assertEqual(xy.maraq_ceki({}), {"1": 0.000001, "2": 0.001, "3": 1, "4": 1000, "5": 1000000})

    def test_cut_answer_keeps_the_whole_items(self):
        whole = {"id": "1", "s": "usta", "c": "Usta qırılmış borunu lehimlə bərpa edir"}
        cut = "[" + json.dumps(whole, ensure_ascii=False) + ', {"id": "2", "s": "hadise", "c": "Sürücü son anda'
        self.assertEqual(xy.json_list(cut), [whole])
        self.assertIsNone(xy.json_list('[{"id": "1", "s": "us'), "heç bir tam element yoxdur")
        self.assertIsNone(xy.json_list(""))
        self.assertEqual(xy.json_list("[]"), [], "boş seçim — boş siyahı, ehtiyat yolu yox")
        self.assertEqual(xy.json_list('```json\n["5"]\n```'), ["5"])

    def test_cut_reel_answer_still_gives_captioned_videos(self):
        from unittest import mock
        tamir = xy.candidate("TamirveTadilat", post(author={"screen_name": "TamirveTadilat"}, id="2123096874748186941"), set(), NOW)
        gs = xy.candidate("GalatasaraySK", post(id="2123096874748186942"), set(), NOW)
        cut = ('[{"id": "2123096874748186941", "s": "usta", "c": "Usta qırılmış plastik borunu lehimlə bərpa edir"}, '
               '{"id": "2123096874748186942", "s": "hadise", "c": "Qalatasaray futbolçu')
        with mock.patch.dict(xy.os.environ, {"GEMINI_API_KEY": "k"}), mock.patch.object(xy, "ask_gemini", return_value=cut):
            self.assertEqual(xy.pick_reels([tamir, gs], 6), [tamir["id"]], "kəsik cavabda ehtiyat yoluna keçilmir")
        self.assertEqual(xy.REEL_META[tamir["id"]], {"sinif": "u", "c": "Usta qırılmış plastik borunu lehimlə bərpa edir"})


class VideolentQusurTest(unittest.TestCase):
    """Koordinator, 2026-12-01 (Videolent canlı qüsurları): türkcə izah lentə düşməsin — silinən izah eyni sorğuda azərbaycanca yenidən
    yazdırılır; mətn kadrı demirsə izah yazılmır; sahibin 14 seçimi maraq balında müsbət nümunədir."""

    def test_a_removed_turkish_caption_is_rewritten_in_the_same_request(self):
        from unittest import mock
        t = lambda h: (NOW - datetime.timedelta(hours=h)).isoformat(timespec="seconds")
        rows = [{"id": "2127752929318993967", "handle": "bosunatiklama", "at": t(3), "v": 474397, "cd": 1,
                 "src": ["Muş'ta oto galerinin önündeki araçlarla fotoğraf çekip yoluna devam eden aileye araba hediye edilecek."]},
                {"id": "2", "at": t(3), "v": 900, "cd": 3, "src": ["x"]}, {"id": "3", "at": t(3), "v": 800, "cd": 1, "c": "var", "src": ["x"]},
                {"id": "4", "at": t(50), "v": 700, "cd": 1, "src": ["x"]}, {"id": "5", "at": t(3), "v": 600, "src": ["x"]},
                {"id": "6", "at": t(3), "v": 999, "cd": 2, "src": ["y"]}, "pozuq"]
        self.assertEqual([r["id"] for r in xy.izah_novbe(rows, NOW)], ["2127752929318993967", "6"],
                         "izahı silinmiş, 48 saat, cd < 3, ən çox baxılan əvvəl")
        tamir = xy.candidate("TamirveTadilat", post(author={"screen_name": "TamirveTadilat"}, id="2123096874748186941"), set(), NOW)
        answer = json.dumps([{"id": tamir["id"], "s": "usta", "c": "Usta qırılmış plastik borunu lehimlə bərpa edir", "m": 4},
                             {"id": "2127752929318993967", "c": "Muşda avtosalonun önündə şəkil çəkdirən ailəyə maşın hədiyyə ediləcək", "m": 5}],
                            ensure_ascii=False)
        sent = []
        xy.IZAH_NOVBE[:] = [rows[0]]
        xy.IZAH_YENI.clear()
        xy.MARAQ_BAL.clear()
        try:
            with mock.patch.dict(xy.os.environ, {"GEMINI_API_KEY": "k"}), \
                 mock.patch.object(xy, "ask_gemini", side_effect=lambda p, k, n, lite=False: sent.append(p) or answer):
                self.assertEqual(xy.pick_reels([tamir], 6), [tamir["id"]], "yenidən yazılan video seçimə qatılmır")
            self.assertEqual(len(sent), 1, "ayrıca sorğu yoxdur")
            self.assertIn("Azərbaycan dilində izah yaz (bu videoları seçmə; əvvəlki izah türkcə və ya yanlış idi — HƏR BİRİ", sent[0])
            self.assertIn('{"id", "c", "ru", "en", "m", "ms"}', sent[0], "bal da bu siyahıda istənir")
            self.assertIn("- id 2127752929318993967, hesab @bosunatiklama: Muş'ta oto galerinin", sent[0])
            self.assertEqual(xy.IZAH_YENI, {"2127752929318993967": {"c": "Muşda avtosalonun önündə şəkil çəkdirən ailəyə maşın hədiyyə ediləcək"}})
            self.assertEqual(xy.MARAQ_BAL["2127752929318993967"], {"mb": 5}, "eyni element balı da daşıya bilər")
        finally:
            xy.IZAH_NOVBE[:] = []
            xy.IZAH_YENI.clear()
            xy.MARAQ_BAL.clear()
        src = (ROOT / ".github" / "scripts" / "x_yazici.py").read_text(encoding="utf-8")
        self.assertIn("if c and not xm.izah_check(c) and not xm.turkce(c):", src, "yeni izah da yoxlamadan keçir")
        self.assertIn('elif k == "c" and k in row and xm.turkce(row[k]):', src, "yeni seçilən videonun türkcə izahı düşür")
        wf = (ROOT / ".github" / "workflows" / "x-yazici.yml").read_text(encoding="utf-8")
        step = wf.index("run: node .github/scripts/videolent-yoxla.cjs oz_x.json")
        self.assertLess(wf.index("run: python -u .github/scripts/x_yazici.py"), step)
        self.assertLess(step, wf.index("Növbəni x-novbe budağına göndər"), "yoxlama növbə göndərilməzdən əvvəl")

    def test_the_caption_rules_and_the_owners_fourteen_picks(self):
        p = xy.REELS_PROMPT.format(n=12, items="- x")
        for word in ("İzah YALNIZ Azərbaycan dilindədir", "türk paylaşımının mətnini köçürmə", "Videonu tam görmürsən",
                     "He turned a major", "boş qalsın", "izah deyil",
                     # sahibin 14 seçimi (2026-12-01 axşam): usta işi, qeyri-adi texnika və elm, polis və qəza, futbol, insan hekayəsi, heyvan
                     "qırılmış borunu və laminatı təmiri", "bacanı", "mikroskop altında", "Praqada", "dronunun telefon oğrusunu", "Oklahomada",
                     "dəmiryol keçidində ilişən Lamborghini", "illər əvvəlki ən gözəl qolları", "Muşda avtosalonun", "pişiklərin", "ən bahalı balığının",
                     "qarlı küçədə",
                     "vəhşi heyvanla gözlənilməz qarşılaşma"):
            self.assertIn(word, p, word)
        self.assertNotIn("Heyvan, təbiət və kosmos yalnız insan işinin", p, "sahibin seçimlərindən sonra heyvan da yüksək bal ala bilər")


class SekilTest(unittest.TestCase):
    """Koordinator, 2026-12-01: «Kadrsız bal riski … pulsuz həll var» — önizləmə şəkli eyni sorğuda (yeni sorğu yoxdur, ffmpeg yoxdur);
    apostrof və qohumluq sözləri (türkcə «baba» — «ata»)."""

    def test_preview_images_ride_in_the_same_request(self):
        self.assertEqual(xy.sekil_url("https://pbs.twimg.com/amplify_video_thumb/2127466337597325312/img/qYnbR8HUlqGC760e.jpg"),
                         "https://pbs.twimg.com/amplify_video_thumb/2127466337597325312/img/qYnbR8HUlqGC760e?format=jpg&name=360x360")
        self.assertEqual(xy.sekil_url("https://pbs.twimg.com/ext_tw_video_thumb/1/pu/img/a.jpg?name=orig"),
                         "https://pbs.twimg.com/ext_tw_video_thumb/1/pu/img/a?format=jpg&name=360x360")
        for bad in ("https://evil.example/a.jpg", "http://pbs.twimg.com/a.jpg", "", None, "https://pbs.twimg.com/a.mp4"):
            self.assertIsNone(xy.sekil_url(bad), repr(bad))
        jpg = b"\xff\xd8kadr"
        asked = []
        def fetch(u):
            asked.append(u)
            return None if "yox" in u else jpg
        import contextlib
        import io
        with contextlib.redirect_stdout(io.StringIO()) as out:
            got = xy.sekiller([("1", "https://pbs.twimg.com/a/1.jpg"), ("2", "https://pbs.twimg.com/a/yox.jpg"), ("1", "https://pbs.twimg.com/a/1b.jpg"),
                               ("3", "https://evil.example/3.jpg"), ("4", "https://pbs.twimg.com/a/4.jpg")], fetch=fetch)
        self.assertEqual(got, [("1", jpg), ("4", jpg)], "sıra qorunur, hər id bir dəfə, alınmayan və yad ünvan ötürülür")
        self.assertEqual(len(asked), 3)
        self.assertIn("Önizləmə şəkli: 2/3", out.getvalue())
        self.assertEqual(xy.sekiller([]), [])
        self.assertLessEqual(xy.SEKIL_MAX, 250, "sorğu ~5 MB-dan böyük olmasın (inline hədd 20 MB)")

    def test_gemini_gets_the_images_as_numbered_inline_parts(self):
        import contextlib
        import io
        from unittest import mock
        sent = {}
        def fake_urlopen(req, timeout=None):
            sent.update(json.loads(req.data))
            return io.BytesIO(json.dumps({"candidates": [{"finishReason": "STOP", "content": {"parts": [{"text": "[]"}]}}]}).encode("utf-8"))
        with mock.patch.object(xy, "_safe_models", return_value=["ok-flash"]), mock.patch.object(xy, "GEMINI_MODEL", ""), \
             mock.patch.object(xy.urllib.request, "urlopen", fake_urlopen), contextlib.redirect_stdout(io.StringIO()) as out:
            self.assertEqual(xy.ask_gemini("p", "k", 100, images=[("2127", b"\xff\xd8a"), ("2128", b"\xff\xd8b")]), "[]")
        parts = sent["contents"][0]["parts"]
        self.assertEqual([p["text"] for p in parts if "text" in p], ["p", "Şəkil 2127:", "Şəkil 2128:"], "hər şəkil öz nömrəsi ilə")
        self.assertEqual(parts[2], {"inline_data": {"mime_type": "image/jpeg", "data": "/9hh"}})
        self.assertRegex(out.getvalue(), r"Gemini sorğusu: \d+ KB, 2 şəkil, [\d.]+ s", "ölçü və gecikmə jurnalda")
        # pick_reels: şəkillər yalnız X_SEKIL=1 olanda (iş axını verir); namizəd, qiymətləndirmə və yenidən yazma videoları.
        tamir = xy.candidate("TamirveTadilat", post(author={"screen_name": "TamirveTadilat"}, id="2123096874748186941"), set(), NOW)
        calls = []
        xy.MARAQ_NOVBE[:] = [{"id": "2127560812919443522", "handle": "Rainmaker1973", "v": 64276, "src": ["Never give up"],
                              "poster": "https://pbs.twimg.com/amplify_video_thumb/9/img/p.jpg"}]
        try:
            for env, n in (({"GEMINI_API_KEY": "k"}, 0), ({"GEMINI_API_KEY": "k", "X_SEKIL": "1"}, 2)):
                calls.clear()
                with mock.patch.dict(xy.os.environ, env, clear=False), \
                     mock.patch.object(xy, "sekiller", side_effect=lambda pairs, fetch=None: [(p, b"\xff\xd8") for p, u in pairs if u]), \
                     mock.patch.object(xy, "ask_gemini", side_effect=lambda *a, **k: calls.append(k) or "[]"):
                    if "X_SEKIL" not in env:
                        xy.os.environ.pop("X_SEKIL", None)
                    xy.pick_reels([tamir], 6)
                self.assertEqual(len(calls), 1, "bir sorğu")
                self.assertEqual([p for p, _ in calls[0].get("images", [])], [tamir["id"], "2127560812919443522"][:n], env)
        finally:
            xy.MARAQ_NOVBE[:] = []
        wf = (ROOT / ".github" / "workflows" / "x-yazici.yml").read_text(encoding="utf-8")
        self.assertIn("X_SEKIL: ${{ vars.X_SEKIL || '0' }}", wf, "şəkil söndürülüb: flash-lite onu işlətmir, işə 40–45 s əlavə edirdi")
        self.assertEqual(xy.MARAQ_V, 4, "şkala 1–10: hamısı yenidən qiymətləndirilir")

    def test_the_rules_for_apostrophes_and_kinship_words(self):
        p = xy.REELS_PROMPT.format(n=12, items="- x")
        for word in ("apostrof YOXDUR", "«Samsunda», «Başakşehirdə», «İraolanın», «Jakobsa»", "türkcə «baba» — «ata»", "«grandfather» — «baba»",
                     "kimin nə etdiyi mənbədəki kimi", "şəkildə AYDIN görünəndən yaz", "Şəkil <id>"):
            self.assertIn(word, p, word)
        src = (ROOT / ".github" / "scripts" / "x_yazici.py").read_text(encoding="utf-8")
        self.assertIn('c = xm.apostrof(izah(g.get("c")))', src, "yeni izahda apostrof düzəlir")
        self.assertIn('{\\"id\\", \\"c\\", \\"ru\\", \\"en\\", \\"m\\", \\"ms\\"}', src, "yenidən yazmada rus və ingilis izahı və bal da")


class OxsarliqTest(unittest.TestCase):
    """Koordinator, 2026-12-01 axşam: şkala 1–10; bərabər balda sahibin seçimlərinə oxşarlıq (Gemini embedding, ayrı kvota); sahibin
    seçimləri redaksiya siyahısında, «yalnız model» yeri jurnalda."""

    def test_similarity_to_the_owners_picks_is_written_once_per_row(self):
        import io
        t = lambda h: (NOW - datetime.timedelta(hours=h)).isoformat(timespec="seconds")
        pick = sorted(xy.xm.SAHIB_SECIM)[:2]
        rows = [{"id": pick[0], "at": t(5), "v": 10, "c": "Çoban iti sürünü yığır"}, {"id": pick[1], "at": t(5), "v": 20, "c": "Usta borunu təmir edir"},
                {"id": "5", "at": t(5), "v": 900, "c": "İt qoyunları yığır"}, {"id": "6", "at": t(5), "v": 100, "c": "NBA oyunu"},
                {"id": "7", "at": t(60), "v": 9, "c": "köhnə"}, {"id": "8", "at": t(5), "v": 50, "c": "var", "o": 40}]
        vecs = {"Çoban iti sürünü yığır": [1, 0], "Usta borunu təmir edir": [0, 1], "İt qoyunları yığır": [0.9, 0.1], "NBA oyunu": [-1, 0]}
        sent = []
        def post(req, timeout=None):
            body = json.loads(req.data)
            sent.append(body)
            self.assertIn(":batchEmbedContents", req.full_url)
            return io.BytesIO(json.dumps({"embeddings": [{"values": vecs[r["content"]["parts"][0]["text"]]} for r in body["requests"]]}).encode("utf-8"))
        sahib = {}
        n, req, why = xy.oxsarliq(rows, sahib, NOW, "k", post=post)
        self.assertEqual((n, req, why), (4, 1, ""), "bir sorğu: sahibin 2 seçiminin vektoru + 4 sətir (48 saatdan köhnə və «o»-su olan getmir)")
        self.assertEqual(len(sent[0]["requests"]), 6)
        self.assertEqual(sent[0]["requests"][0]["outputDimensionality"], xy.EMB_OLCU)
        self.assertEqual(rows[2]["o"], 99, "it — sahibin it seçiminə yaxın")
        self.assertEqual(rows[3]["o"], 0, "NBA — uzaq")
        self.assertEqual(rows[0]["o"], 0, "seçimin öz oxşarlığı digər seçimlərə görədir (yalnız model yeri üçün)")
        self.assertEqual(set(sahib["v"]), set(pick))
        self.assertEqual(xy.oxsarliq(rows, sahib, NOW, "k", post=post), (0, 0, ""), "hər sətir bir dəfə; vektorlar keşdədir")
        # Gündəlik kvota bitəndə həmin kvota günü bir də soruşulmur.
        rows.append({"id": "9", "at": t(1), "v": 5, "c": "NBA oyunu"})
        def quota(req, timeout=None):
            raise xy.urllib.error.HTTPError(req.full_url, 429, "x", {}, io.BytesIO(json.dumps({"error": {"message": "Quota exceeded for metric: embed_content_free_tier_requests, limit: 1000, PerDay"}}).encode("utf-8")))
        n, req, why = xy.oxsarliq(rows, sahib, NOW, "k", post=quota)
        self.assertEqual((n, req), (0, 1))
        self.assertIn("429", why)
        self.assertEqual(xy.oxsarliq(rows, sahib, NOW, "k", post=post), (0, 0, "embedding kvotası bu gün bitib"))
        self.assertLessEqual(xy.EMB_SAY, 50, "bir işdə az mətn: pulsuz kvota (~1000/gün)")

    def test_the_owners_picks_are_measured_without_the_list_too(self):
        import contextlib
        import io
        import tempfile
        t = lambda h: (NOW - datetime.timedelta(hours=h)).isoformat(timespec="seconds")
        pick = sorted(xy.xm.SAHIB_SECIM)[0]
        def row(pid, v, mb, o):
            return {"id": pid, "handle": "TamirveTadilat", "post": f"https://x.com/TamirveTadilat/status/{pid}",
                    "video": f"https://video.twimg.com/amplify_video/{pid}/vid/avc1/720x1280/a.mp4?tag=29",
                    "poster": "https://pbs.twimg.com/amplify_video_thumb/1/img/a.jpg", "w": 720, "h": 1280, "at": t(3),
                    "src": ["Usta işi"], "c": "Usta borunu təmir edir", "sinif": "u", "v": v, "mb": mb, "mv": 4, "o": o}
        rows = [row(pick, 12000, 7, 60)] + [row(str(2127000000000000100 + i), 500000 - i, 8, 40) for i in range(40)]
        with tempfile.TemporaryDirectory() as d:
            p = pathlib.Path(d) / "oz_x.json"
            p.write_text(json.dumps({"v": 1, "items": [], "reels": rows, "az": {"m": {"texnika": 1.0}, "mq": {"1": 1e-6, "2": 1e-3, "3": 1, "4": 1e3, "5": 1e6}}}), encoding="utf-8")
            with contextlib.redirect_stdout(io.StringIO()) as out:
                xy.sahib_olcu(NOW, p)
        self.assertIn("Maraq 9–10: pəncərədə 0/41 video (yalnız model)", out.getvalue())
        self.assertIn(f"Sahibin seçimləri (yalnız model): ilk 30-da 0/1; {pick[-6:]} 41→1", out.getvalue(),
                      "model onu 41-ci qoyur (bal 7 < 8), siyahı ilə 1-ci")


class DefterTest(unittest.TestCase):
    """Gemini kvota dəftəri (koordinator, 2026-12-03): X yazıçısının sorğuları video xəttinin dəftərinə düşür (gemini-say formatı);
    429 «günlük limit» modeli limiti ilə bitmiş yazır. Dəftər yalnız GEMINI_SAY_FAYL verilibsə yazılır."""

    def test_successful_calls_and_a_daily_429_go_to_the_ledger_file(self):
        import contextlib
        import io
        import tempfile
        import urllib.error
        from unittest import mock
        path = pathlib.Path(tempfile.mkdtemp()) / "gemini.json"
        gunluk = json.dumps({"error": {"code": 429, "message": "You exceeded your current quota", "details": [
            {"@type": "type.googleapis.com/google.rpc.QuotaFailure", "violations": [
                {"quotaId": "GenerateRequestsPerDayPerProjectPerModel-FreeTier", "quotaValue": "20"}]}]}}).encode("utf-8")
        def fake_urlopen(req, timeout=None):
            if "/limitli-flash:" in req.full_url:
                raise urllib.error.HTTPError(req.full_url, 429, "Too Many Requests", {}, io.BytesIO(gunluk))
            return io.BytesIO(json.dumps({"candidates": [{"finishReason": "STOP", "content": {"parts": [{"text": "[]"}]}}]}).encode("utf-8"))
        with mock.patch.dict(xy.os.environ, {"GEMINI_SAY_FAYL": str(path)}), \
             mock.patch.object(xy, "_safe_models", return_value=["limitli-flash", "ok-flash"]), mock.patch.object(xy, "GEMINI_MODEL", ""), \
             mock.patch.object(xy.urllib.request, "urlopen", fake_urlopen), contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(xy.ask_gemini("p", "k", 100), "[]")
            self.assertEqual(xy.ask_gemini("p", "k", 100), "[]")
        d = json.loads(path.read_text(encoding="utf-8"))
        self.assertEqual(d["gun"], xy._kvota_gunu())
        self.assertEqual(d["n"], {"ok-flash": 2})
        self.assertEqual(d["m"], {"X yazıçısı": 2})
        self.assertIn("limitli-flash", d["bitib"], "günlük limit — model bitib")
        self.assertEqual(d["limit"], {"limitli-flash": 20})

    def test_quota_day_is_pacific_and_only_daily_429_counts(self):
        self.assertEqual(xy._kvota_gunu(datetime.datetime(2026, 12, 3, 7, 59, tzinfo=datetime.timezone.utc)), "2026-12-02")
        self.assertEqual(xy._kvota_gunu(datetime.datetime(2026, 12, 3, 8, 0, tzinfo=datetime.timezone.utc)), "2026-12-03", "Bakı 12:00")
        dakika = json.dumps({"error": {"details": [{"violations": [{"quotaId": "GenerateRequestsPerMinutePerProjectPerModel", "quotaValue": "15"}]}]}}).encode()
        self.assertIsNone(xy._gunluk_limit(dakika), "dəqiqəlik limit gün bitmir")
        self.assertIsNone(xy._gunluk_limit(b"not json"))
        self.assertEqual(xy._gunluk_limit(json.dumps({"error": {"details": [{"violations": [{"quotaId": "X-PerDay"}]}]}}).encode()), 0)

    def test_without_the_variable_nothing_is_written_and_the_workflow_ships_the_ledger_as_a_video_durum_artifact(self):
        import tempfile
        from unittest import mock
        path = pathlib.Path(tempfile.mkdtemp()) / "yox.json"
        with mock.patch.dict(xy.os.environ, {}, clear=False):
            xy.os.environ.pop("GEMINI_SAY_FAYL", None)
            xy.defter_qeyd(model="m")
        self.assertFalse(path.exists())
        wf = (ROOT / ".github" / "workflows" / "x-yazici.yml").read_text(encoding="utf-8")
        self.assertIn("GEMINI_SAY_FAYL: ${{ runner.temp }}/gemini-say/gemini.json", wf)
        self.assertIn('node .github/scripts/video-durum.cjs defter-ferq "$RUNNER_TEMP/gemini-say/gemini.json" video-durum/ferq.json', wf)
        self.assertRegex(wf, r"name: video-durum\n\s+path: video-durum/ferq\.json", "növbəti video seçən birləşdirir (video-durum.cjs birlesdir)")

    def test_second_key_only_after_the_first_keys_daily_limit(self):
        """İkinci açar (sahib, 2026-12-03): açar 1-də 429 «günlük limit» → həmin model açar 2 ilə; dəftərdə « (açar 2)»; 503 açar 2-yə keçirmir."""
        import contextlib
        import io
        import tempfile
        import urllib.error
        from unittest import mock
        gunluk = json.dumps({"error": {"code": 429, "message": "You exceeded your current quota", "details": [
            {"violations": [{"quotaId": "GenerateRequestsPerDayPerProjectPerModel-FreeTier", "quotaValue": "20"}]}]}}).encode("utf-8")
        for k1, k2, gozlenen, acarlar in (("gunluk", "ok", "[]", ["k1", "k2"]), ("503", "ok", "", ["k1", "k1", "k1"]), ("gunluk", "gunluk", "", ["k1", "k2"])):
            path = pathlib.Path(tempfile.mkdtemp()) / "gemini.json"
            calls = []
            def fake_urlopen(req, timeout=None):
                k = req.get_header("X-goog-api-key")
                calls.append(k)
                c = k1 if k == "k1" else k2
                if c == "gunluk":
                    raise urllib.error.HTTPError(req.full_url, 429, "Too Many Requests", {}, io.BytesIO(gunluk))
                if c == "503":
                    raise urllib.error.HTTPError(req.full_url, 503, "Unavailable", {}, io.BytesIO(b"{}"))
                return io.BytesIO(json.dumps({"candidates": [{"finishReason": "STOP", "content": {"parts": [{"text": "[]"}]}}]}).encode("utf-8"))
            xy.gunluk_bitdi.clear()
            with mock.patch.dict(xy.os.environ, {"GEMINI_SAY_FAYL": str(path), "GEMINI_API_KEY_2": "k2"}), \
                 mock.patch.object(xy, "_safe_models", return_value=["tek-flash"]), mock.patch.object(xy, "GEMINI_MODEL", ""), \
                 mock.patch.object(xy.time, "sleep", lambda s: None), \
                 mock.patch.object(xy.urllib.request, "urlopen", fake_urlopen), contextlib.redirect_stdout(io.StringIO()) as out:
                self.assertEqual(xy.ask_gemini("p", "k1", 100), gozlenen)
            self.assertEqual(calls, acarlar, (k1, k2))
            if gozlenen:
                d = json.loads(path.read_text(encoding="utf-8"))
                self.assertEqual(d["n"], {"tek-flash (açar 2)": 1})
                self.assertIn("tek-flash", d["bitib"])
                self.assertIn("Model: tek-flash — AÇAR 2", out.getvalue())
        xy.gunluk_bitdi.clear()
