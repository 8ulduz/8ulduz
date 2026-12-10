"""Liqa seçiləndə oyunlar və canlı hesab (sahib 2026-11-26: «çempionlar liqası oyunları bitdi. 1 dəq keçdi. cədvəl dəyişmədi …
İstənilən liqanı seçəndə cədvəlin altında və bölmədə oyunlar və canlı skorlar olsun. Bu bütün turnirlərdə bu cür olsun»).

Real məlumat (tests/fixtures/canli_liqa/, 2026-11-25 axşamı): main-dəki data/futbol/cl.json (21:41, 20:00 oyunları hələ oynanmayıb),
cempionsip.json və avroliqa.json-dan kəsiklər; TheSportsDB livescore cavabları (22:12 UTC, futbol və Avroliqa); data/canli.json-un
21:39 (7 ÇL oyunu gedir) və 22:03 (bitib) nüsxələri. liqa-cl-2140.json və liqa-cl-2212.json sayt testlərinin (tests/oyunlar.test.cjs)
işlətdiyi canlı nüsxələrdir: burada eyni girişdən təzədən qurulur və tutuşdurulur."""
import contextlib
import datetime
import io
import json, re
import pathlib
import tempfile
import unittest
import urllib.error
from unittest.mock import patch

import updater

FIX = pathlib.Path(__file__).parent / "fixtures" / "canli_liqa"
UTC = datetime.timezone.utc


def load(name):
    return json.loads((FIX / name).read_text(encoding="utf-8"))


def at(h, m):
    return datetime.datetime(2026, 11, 25, h, m, tzinfo=UTC)


def rows_2212():
    return updater.tsdb_live_rows(load("livescore-soccer.json")) + updater.tsdb_live_rows(load("livescore-basketball.json")) + \
        updater.canli_live_rows(load("canli-2203.json"))


def live_of(doc, rows, now):
    out = updater.live_league_doc(doc, rows, now)
    return {(g["home"], g["away"]): g.get("live") for g in out["games"]}


class NamesTest(unittest.TestCase):
    def test_the_same_club_under_another_sources_name(self):
        for a, b in [("Atleti", "Atlético Madrid"), ("Shaktar", "Shakhtar Donetsk"), ("PSG", "Paris Saint-Germain"), ("Inter", "Inter Milan"),
                     ("Stuttgart", "VfB Stuttgart"), ("Neftchi Baku", "Neftçi"), ("Sumgayit", "Sumqayıt"), ("Bodo/Glimt", "Bodø/Glimt"),
                     ("Baskonia", "Kosner Baskonia"), ("Club Brugge", "Club Brugge")]:
            self.assertEqual(updater._live_side(a, b), 2, (a, b))

    def test_a_shared_word_is_only_a_maybe_and_other_clubs_are_not_matched(self):
        self.assertEqual(updater._live_side("Man United", "Manchester United"), 1)
        self.assertEqual(updater._live_side("Real Madrid", "Real Betis"), 1, "ortaq «Real» klubu eyniləşdirmir")
        self.assertEqual(updater._live_side("Kapaz", "Kəpəz"), 1)
        self.assertEqual(updater._live_side("Chelsea", "Rubin Kazan"), 0)

    def test_a_maybe_row_never_beats_the_games_own_row(self):
        """Kod auditi 2026-11-29: seçimdə vəziyyət adın gücündən əvvəl gəlirdi. Eyni saatda başlayan «Leicester City – Man United»
        sətri («City» və «United» ortaq sözləri: iki «bəlkə») bitəndə, hələ gedən «Man City – Newcastle United» oyununa onun hesabı
        yazılırdı; öz oyunu gecikəndə isə başqa oyunun canlı hesabı. Güclü uyğunluq varsa zəif sətir sayılmır."""
        doc = {"sport": "football", "teams": {"manchester-city": {"name": "Man City"}, "newcastle-united": {"name": "Newcastle United"}}}
        g = {"date": "2026-11-28T15:00:00+00:00", "home": "manchester-city", "away": "newcastle-united", "played": False}
        at = datetime.datetime(2026, 11, 28, 15, 0, tzinfo=UTC)
        own = {"sport": "football", "t": at, "s": "live", "h": "Manchester City", "a": "Newcastle United", "hs": 1, "as": 0, "min": 88}
        other = {"sport": "football", "t": at, "s": "ft", "h": "Leicester City", "a": "Manchester United", "hs": 0, "as": 3}
        for rows in ([own, other], [other, own]):
            self.assertEqual(updater.match_live(g, doc, rows), {"s": "live", "hs": 1, "as": 0, "min": 88})
        late = {"sport": "football", "t": at, "s": "ns", "h": "Manchester City", "a": "Newcastle United"}
        self.assertIsNone(updater.match_live(g, doc, [late, dict(other, s="live")]), "öz oyunu gecikir: başqa oyunun canlı hesabı yazılmır")
        done = {"sport": "football", "t": at, "s": "ft", "h": "Man City", "a": "Newcastle", "hs": 2, "as": 0}
        self.assertEqual(updater.match_live(g, doc, [own, done]), {"s": "ft", "hs": 2, "as": 0}, "eyni oyun iki mənbədə: vəziyyəti irəlidə olan (qayda qalır)")

    def test_arsenal_tula_does_not_take_the_score_of_arsenals_game(self):
        doc = {"sport": "football", "teams": {"arsenal": {"name": "Arsenal"}, "chelsea": {"name": "Chelsea"}}}
        g = {"date": "2026-11-28T17:30:00+00:00", "home": "arsenal", "away": "chelsea", "played": False}
        row = {"sport": "football", "t": datetime.datetime(2026, 11, 28, 17, 30, tzinfo=UTC), "s": "live", "h": "Arsenal Tula", "a": "Rubin Kazan", "hs": 1, "as": 0}
        self.assertIsNone(updater.match_live(g, doc, [row]), "bir komandanın adı uyğun gəlir, rəqib yox — başqa oyundur")


class HotTest(unittest.TestCase):
    def test_a_league_is_hot_from_30_minutes_before_to_4_hours_after_a_kickoff(self):
        doc = {"games": [{"date": "2026-11-25T20:00:00+00:00", "played": False}]}
        self.assertFalse(updater.league_hot(doc, at(19, 29)))
        self.assertTrue(updater.league_hot(doc, at(19, 31)))
        self.assertTrue(updater.league_hot(doc, at(23, 59)))
        self.assertFalse(updater.league_hot(doc, datetime.datetime(2026, 11, 26, 0, 1, tzinfo=UTC)))
        self.assertFalse(updater.league_hot({"games": [{"date": "2026-11-25T20:00:00+00:00", "state": "off"}]}, at(20, 30)), "təxirə salınan oyun")

    def test_a_game_without_a_time_is_hot_that_night(self):
        doc = {"games": [{"date": "2026-11-25T12:00:00+00:00", "day": True, "played": False}]}
        self.assertFalse(updater.league_hot(doc, at(19, 0)))
        self.assertTrue(updater.league_hot(doc, datetime.datetime(2026, 11, 26, 3, 0, tzinfo=UTC)))


class RealEveningTest(unittest.TestCase):
    """2026-11-25: ÇL-in 20:00 oyunları ~21:53-də bitdi, sayt cədvəli 22:30-a qədər köhnə idi."""

    def test_2140_seven_games_are_live_with_their_score(self):
        live = live_of(load("cl.json"), updater.canli_live_rows(load("canli-2139.json")), at(21, 40))
        running = {k: v for k, v in live.items() if v}
        self.assertEqual(len(running), 7)
        self.assertEqual(running[("paris-saint-germain", "roma")], {"s": "live", "hs": 2, "as": 1})
        self.assertEqual(running[("sporting-cp", "manchester-united")], {"s": "live", "hs": 1, "as": 2})
        self.assertIsNone(live[("sabah", "barcelona")], "mənbənin öz nəticəsi olan oyuna toxunulmur")

    def test_2212_every_champions_league_game_has_its_final_score(self):
        live = live_of(load("cl.json"), rows_2212(), at(22, 12))
        self.assertEqual(sum(1 for v in live.values() if v and v["s"] == "ft"), 7)
        self.assertEqual(live[("atletico-madrid", "viking")], {"s": "ft", "hs": 2, "as": 0})
        self.assertEqual(live[("club-brugge", "liverpool")], {"s": "ft", "hs": 0, "as": 3})
        self.assertEqual(live[("sporting-cp", "manchester-united")], {"s": "ft", "hs": 2, "as": 2},
                         "mənbələr razılaşmır (football-data.org 2:3): eyni oyunun TheSportsDB sətri adla tam uyğundur, o götürülür")

    def test_2212_the_rule_is_the_same_for_the_championship_and_for_basketball(self):
        ch = live_of(load("cempionsip.json"), rows_2212(), at(22, 12))
        self.assertEqual(ch[("bolton-wanderers", "west-bromwich-albion")], {"s": "ft", "hs": 1, "as": 3})
        self.assertEqual(ch[("stoke-city", "millwall")], {"s": "ft", "hs": 2, "as": 1})
        av = live_of(load("avroliqa.json"), rows_2212(), at(22, 12))
        self.assertEqual(av[("kosner-baskonia", "anadolu-efes")], {"s": "ft", "hs": 86, "as": 81})
        self.assertEqual(av[("real-madrid", "zalgiris")], {"s": "ft", "hs": 108, "as": 93})
        football_only = [r for r in rows_2212() if r["sport"] == "football"]
        self.assertFalse(any(live_of(load("avroliqa.json"), football_only, at(22, 12)).values()), "futbol sətri basketbol oyununa düşmür (Real Madrid)")

    def test_the_site_fixtures_are_what_the_updater_writes(self):
        for name, now, rows in (("liqa-cl-2140.json", at(21, 40), updater.canli_live_rows(load("canli-2139.json"))),
                                ("liqa-cl-2212.json", at(22, 12), updater.tsdb_live_rows(load("livescore-soccer.json")) + updater.canli_live_rows(load("canli-2203.json")))):
            self.assertEqual(updater.live_league_doc(load("cl.json"), rows, now), load(name), name)


class FlowTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = pathlib.Path(self.tmp.name)
        self.team, self.canli = root / "data" / "futbol", root / "canli"
        self.team.mkdir(parents=True)
        (root / "data" / "canli.json").write_text((FIX / "canli-2203.json").read_text(encoding="utf-8"), encoding="utf-8")
        for name in ("cl", "cempionsip", "avroliqa"):
            (self.team / f"{name}.json").write_text((FIX / f"{name}.json").read_text(encoding="utf-8"), encoding="utf-8")
        self.leagues = [{"id": "cl"}, {"id": "cempionsip"}, {"id": "avroliqa"}, {"id": "../x"}]
        self.patches = [patch.object(updater, "TEAM_DIR", self.team), patch.object(updater, "LIVE_LEAGUE_DIR", self.canli),
                        patch.object(updater, "LIVE_FILE", root / "data" / "canli.json"), patch.object(updater, "EV_ASK_FILE", root / "sorgu.json")]
        for p in self.patches:
            p.start()

    def tearDown(self):
        for p in self.patches:
            p.stop()
        self.tmp.cleanup()

    def answer(self, asked):
        def fetch(url, timeout=None, headers=None, data=None):
            asked.append(url)
            if "bbci.co.uk" in url:
                return b"{}"   # BBC sətirləri ayrıca testdədir (test_bbc_*): burada TheSportsDB axını yoxlanır
            return (FIX / ("livescore-basketball.json" if "Basketball" in url else "livescore-soccer.json")).read_bytes()
        return fetch

    def test_one_request_per_sport_only_while_a_league_is_hot_and_finished_rounds_are_due(self):
        asked, stamps = [], {}
        with patch.object(updater, "fetch", self.answer(asked)), contextlib.redirect_stdout(io.StringIO()):
            rows, pending = updater.live_league_rows(self.leagues, stamps, at(22, 12), sleep=lambda s: None)
            self.assertEqual(sorted(u.split("s=")[1] for u in asked if "thesportsdb" in u), ["Basketball", "Soccer"])
            self.assertEqual(sum("bbci.co.uk" in u for u in asked), 1, "BBC: bir sorğu (futbol liqası istidir)")
            self.assertTrue(any(r["h"] == "Lille" for r in rows), "data/canli.json sətirləri də")
            self.assertEqual(pending, {"cl": {"5"}, "cempionsip": {"17"}, "avroliqa": {"14"}}, "mənbəsi hələ bitirməyən turlar")
            asked.clear()
            self.assertEqual(updater.live_league_rows(self.leagues, stamps, datetime.datetime(2026, 11, 27, 12, 0, tzinfo=UTC)), ([], {}))
            self.assertEqual(asked, [], "oyun yoxdursa şəbəkə sorğusu yoxdur")

    def test_429_pauses_thesportsdb_for_everybody(self):
        asked, stamps = [], {}
        def busy(url, timeout=None, headers=None, data=None):
            asked.append(url)
            raise urllib.error.HTTPError(url, 429, "Too Many Requests", {}, None)
        with patch.object(updater, "fetch", busy), contextlib.redirect_stdout(io.StringIO()):
            rows, _ = updater.live_league_rows(self.leagues, stamps, at(22, 12), sleep=lambda s: None)
        self.assertEqual(sum("thesportsdb" in u for u in asked), 1, "ikinci idman növü soruşulmur")
        self.assertIn("bbc_until", stamps, "BBC 429 verəndə 10 dəqiqə soruşulmur")
        self.assertEqual(stamps["until"], "2026-11-25T22:27:00+00:00", "tur sorğuları da (tsdb_refresh) 15 dəqiqə gözləyir")
        self.assertTrue(rows, "data/canli.json sətirləri qalır")

    def test_hot_leagues_get_a_live_copy_and_a_cooled_league_loses_it(self):
        with patch.object(updater, "fetch", self.answer([])), contextlib.redirect_stdout(io.StringIO()):
            rows, _ = updater.live_league_rows(self.leagues, {}, at(22, 12), sleep=lambda s: None)
        self.assertEqual(updater.write_live_leagues(self.leagues, rows, at(22, 12)), ["avroliqa.json", "cempionsip.json", "cl.json"])
        cl = json.loads((self.canli / "cl.json").read_text(encoding="utf-8"))
        self.assertEqual(cl["groups"], load("cl.json")["groups"])
        self.assertEqual(sum(1 for g in cl["games"] if (g.get("live") or {}).get("s") == "ft"), 7)
        (self.canli / "kohne.json").write_text("{}", encoding="utf-8")
        self.assertEqual(updater.write_live_leagues(self.leagues, rows, datetime.datetime(2026, 11, 27, 6, 0, tzinfo=UTC)), [])
        self.assertEqual(list(self.canli.glob("*.json")), [], "soyuyan liqanın nüsxəsi silinir")

    def test_live_loop_every_minute_no_request_when_cold_and_never_over_a_fresher_copy(self):
        """Sahib 2026-12-10: «Lask Fenerbahçe 3-5 dəqiqə səhv idi» — canlı hesab yavaş dövrəni gözləmir (pipeline canli_loop, --canli)."""
        (self.team / "index.json").write_text(json.dumps({"leagues": self.leagues}), encoding="utf-8")
        lock = pathlib.Path(self.tmp.name) / "kilid.lock"
        asked = []
        with patch.object(updater, "LIVE_LOCK", lock), patch.object(updater, "fetch", self.answer(asked)), \
                patch.object(updater, "update_live_scores", lambda: asked.append("canli.json")), contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(updater.update_live_fast(datetime.datetime(2026, 12, 25, tzinfo=UTC), sleep=lambda s: None), 0)
            self.assertEqual(asked, [], "isti liqa yoxdursa şəbəkə sorğusu yoxdur")
            self.assertEqual(updater.update_live_fast(at(22, 12), sleep=lambda s: None), 3)
            self.assertEqual(asked[0], "canli.json")
            self.assertEqual(sorted(u.split("s=")[1] for u in asked[1:] if "thesportsdb" in u), ["Basketball", "Soccer"])
            self.assertEqual(json.loads((self.canli / "cl.json").read_text(encoding="utf-8"))["at"], "2026-11-25T22:12:00+00:00")
            # yavaş dövrənin köhnə sətirləri (dövrənin əvvəlində toplanıb) canlı dövrənin təzə nüsxəsinin üstünə yazılmır
            updater.write_live_leagues(self.leagues, [], at(22, 11))
            self.assertEqual(json.loads((self.canli / "cl.json").read_text(encoding="utf-8"))["at"], "2026-11-25T22:12:00+00:00")
        self.assertFalse((self.team / "oyun-yoxlama.json").exists(), "TheSportsDB gözləmə faylını yavaş dövrə yazır")

    def test_football_data_429_pauses_it_for_a_minute_with_ten_second_polling(self):
        asked = []
        def busy(url, timeout=None, headers=None, data=None):
            asked.append(url)
            raise urllib.error.HTTPError(url, 429, "Too Many Requests", {}, None)
        lock = pathlib.Path(self.tmp.name) / "kilid.lock"
        with patch.object(updater, "LIVE_LOCK", lock), patch.object(updater, "fetch", busy), patch.object(updater, "openliga_live", lambda *a: []), \
                patch.dict(updater.os.environ, {"FOOTBALL_DATA_KEY": "x", "API_FOOTBALL_KEY": ""}), contextlib.redirect_stdout(io.StringIO()):
            updater.update_live_scores()
            self.assertEqual(len(asked), 1)
            doc = json.loads(updater.LIVE_FILE.read_text(encoding="utf-8"))
            self.assertIn("fdWait", doc)
            updater.update_live_scores()
            self.assertEqual(len(asked), 1, "bir dəqiqə soruşulmur")

    def test_live_scores_are_locked_against_the_slow_cycle(self):
        src = (pathlib.Path(updater.__file__)).read_text(encoding="utf-8")
        self.assertIn("@_live_locked\ndef update_live_scores():", src, "API-Football sayğacı və canli.json bir prosesdən yazılır")
        self.assertIn('"--canli" in sys.argv', src)
        sh = (pathlib.Path(updater.__file__).parent / ".github" / "scripts" / "pipeline.sh").read_text(encoding="utf-8")
        self.assertEqual(int(re.search(r'^CANLI_EVERY="\$\{CANLI_EVERY:-(\d+)\}"', sh, re.M).group(1)), 10, "sahib: mənbə 10 saniyədən bir")
        loop = sh[sh.index("canli_loop() {"):sh.index("# Tıxac ölçüsü")]
        self.assertIn('"$CUR/updater.py" --canli', loop)
        self.assertNotIn("run_py", loop, "köhnə kod ehtiyatı --canli bilmir, tam yeniləməyə keçərdi")
        self.assertIn("canli_loop &\nCANLI_PID=$!", sh)
        self.assertIn('[ -n "$CANLI_PID" ] && kill "$CANLI_PID"', sh)

    def test_bbc_gives_minute_scorers_penalties_and_red_cards_and_events_are_kept(self):
        """Sahib 2026-12-10: «qolu kim vurub, kartı kim alıb neçənci dəqiqələrdə hamısı görünməlidir»; real BBC cavabı (2026-12-09 21:48 UTC)."""
        rows = updater.bbc_live_rows(json.loads((FIX / "bbc-2148.json").read_text(encoding="utf-8")))
        ars = next(r for r in rows if r["h"] == "Arsenal")
        self.assertEqual((ars["s"], ars["min"], ars["hs"], ars["as"]), ("live", 87, 2, 4))
        self.assertIn(["45+3", "g", 1, "J. Bellingham"], ars["ev"])
        dor = next(r for r in rows if r["h"] == "Borussia Dortmund")
        self.assertIn(["63", "p", 0, "S. Guirassy"], dor["ev"])
        pre = next(r for r in rows if r["h"] == "Preston North End")
        self.assertEqual((pre["s"], pre["ev"][-1]), ("ft", ["90+4", "r", 0, "O. Offiah"]), "iki sarı = qırmızı")
        self.assertTrue(all(r["sport"] == "football" and "min" not in r for r in rows if r["s"] != "live"))
        # Liqanın oyunu ilə bağlanır: gedən oyunda dəqiqə və hadisələr, bitmiş oyunda (hesabına toxunmadan) hadisələr
        doc = {"id": "cl", "teams": {"arsenal": {"name": "Arsenal"}, "real-madrid": {"name": "Real Madrid"},
                                     "slovan-bratislava": {"name": "Slovan Bratislava"}, "shakhtar-donetsk": {"name": "Shakhtar Donetsk"}},
               "groups": [], "games": [{"date": "2026-12-09T20:00:00+00:00", "home": "arsenal", "away": "real-madrid", "played": False},
                                       {"date": "2026-12-09T17:45:00+00:00", "home": "slovan-bratislava", "away": "shakhtar-donetsk", "played": True, "hs": 0, "as": 3}]}
        out = updater.live_league_doc(doc, rows, datetime.datetime(2026, 12, 9, 21, 48, tzinfo=UTC))
        live, done = out["games"]
        self.assertEqual(live["live"], {"s": "live", "hs": 2, "as": 4, "min": 87})
        self.assertEqual(live["ev"][0], ["2", "g", 1, "K. Mbappé"])
        self.assertEqual(done["ev"][0], ["4", "g", 1, "Alisson Santana"])
        self.assertNotIn("live", done, "bitmiş oyunun hesabı liqanın öz mənbəyindəndir")
        # Pəncərə bitəndən sonra da: hadisələr liqanın faylına yazılır
        self.canli.mkdir(parents=True, exist_ok=True)
        (self.canli / "cl.json").write_text(json.dumps(out), encoding="utf-8")
        (self.team / "cl.json").write_text(json.dumps(doc), encoding="utf-8")
        self.assertEqual(updater.keep_events([{"id": "cl"}], datetime.datetime(2026, 12, 10, 3, 0, tzinfo=UTC)), 2)
        main = json.loads((self.team / "cl.json").read_text(encoding="utf-8"))
        self.assertEqual(main["games"][0]["ev"], live["ev"])
        store = json.loads((self.team / "hadise.json").read_text(encoding="utf-8"))
        self.assertIn("arsenal~real-madrid~20261209", store["cl"])
        self.assertEqual(updater.keep_events([{"id": "cl"}], datetime.datetime(2027, 1, 20, tzinfo=UTC)), 0)
        self.assertEqual(json.loads((self.team / "hadise.json").read_text(encoding="utf-8")), {}, "30 gündən köhnə yaddaş silinir")

    def test_yellow_cards_from_uefa_and_livescore_merge_with_bbc(self):
        """Sahib 2026-12-10: «sarı kart verən yerlər?» — BBC qol və qırmızı kart, UEFA/LiveScore sarı kart; hadisələr birləşir."""
        uefa = [{"id": "2047001", "status": "LIVE", "phase": "SECOND_HALF", "minute": {"normal": 67}, "kickOffTime": {"dateTime": "2026-12-09T20:00:00Z"},
                 "homeTeam": {"id": "52280", "internationalName": "LASK"}, "awayTeam": {"id": "50001", "internationalName": "Fenerbahçe"},
                 "score": {"total": {"home": 1, "away": 2}},
                 "playerEvents": {"scorers": [{"teamId": "50001", "goalType": "SCORED", "time": {"minute": 26}, "player": {"internationalName": "Guendouzi"}},
                                              {"teamId": "52280", "goalType": "SCORED", "time": {"minute": 58}, "player": {"internationalName": "Adeniran"}},
                                              {"teamId": "50001", "goalType": "PENALTY", "time": {"minute": 45, "injuryMinute": 2}, "player": {"internationalName": "Asensio"}}],
                                  "redCards": []}}]
        rows = updater.uefa_live_rows(uefa)
        self.assertEqual((rows[0]["s"], rows[0]["min"], rows[0]["hs"], rows[0]["as"], rows[0]["uefa"]), ("live", 67, 1, 2, "2047001"))
        self.assertEqual(rows[0]["ev"], [["26", "g", 1, "Guendouzi"], ["45+2", "p", 1, "Asensio"], ["58", "g", 0, "Adeniran"]])
        self.assertEqual(updater.uefa_live_rows([dict(uefa[0], phase="HALF_TIME_BREAK")])[0]["s"], "ht")
        items = [{"type": "YELLOW_CARD", "time": {"minute": 31}, "timestamp": "2026-12-09T20:33:00Z", "primaryActor": {"team": {"id": "52280"}, "person": {"internationalName": "Ljubic"}}},
                 {"type": "GOAL", "time": {"minute": 26}, "timestamp": "2026-12-09T20:27:00Z", "totalScore": {"home": 0, "away": 1},
                  "primaryActor": {"team": {"id": "50001"}, "person": {"internationalName": "Guendouzi"}}},
                 {"type": "GOAL", "subType": "OWN_GOAL", "time": {"minute": 70}, "timestamp": "2026-12-09T21:30:00Z", "totalScore": {"home": 2, "away": 2},
                  "primaryActor": {"team": {"id": "50001"}, "person": {"internationalName": "Skriniar"}}},
                 {"type": "RED_CARD", "time": {"minute": 88}, "timestamp": "2026-12-09T21:50:00Z", "primaryActor": {"team": {"id": "50001"}, "person": {"internationalName": "Amrabat"}}},
                 {"type": "SUBSTITUTION", "time": {"minute": 60}, "timestamp": "2026-12-09T21:10:00Z", "primaryActor": {"team": {"id": "50001"}, "person": {"internationalName": "X"}}}]
        self.assertEqual(updater.uefa_match_events(items, "52280"),
                         [["26", "g", 1, "Guendouzi"], ["31", "y", 0, "Ljubic"], ["70", "o", 0, "Skriniar"], ["88", "r", 1, "Amrabat"]])
        # LiveScore.com: real siyahı (2026-12-09 21:48 UTC)
        ls = updater.ls_live_rows(json.loads((FIX / "livescore-2148.json").read_text(encoding="utf-8")))
        ars = next(r for r in ls if r["h"] == "Arsenal")
        self.assertEqual((ars["s"], ars["min"], ars["hs"], ars["as"]), ("live", 88, 2, 4))
        self.assertTrue(ars["ls"].isdigit())
        inc = {"Incs": {"1": [{"Min": 12, "Nm": 1, "IT": 36, "Pn": "Saka"}, {"Min": 20, "Nm": 2, "IT": 43, "Pn": "Valverde"}],
                        "2": [{"Min": 90, "MinEx": 3, "Nm": 2, "IT": 37, "Pn": "Mbappe"}, {"Min": 80, "Nm": 1, "IT": 45, "Pn": "Saliba"}]}}
        self.assertEqual(updater.ls_incident_events(inc, 1, 1),
                         [["12", "g", 0, "Saka"], ["20", "y", 1, "Valverde"], ["80", "r", 0, "Saliba"], ["90+3", "p", 1, "Mbappe"]])
        self.assertEqual(updater.ls_incident_events(inc, 3, 1), [], "qol kodları hesabla düz gəlmirsə (kodlar dəyişib) heç nə yazılmır")
        # Birləşmə: BBC (qol, qırmızı) əsas, sarı kart başqa mənbədən; ad yerdəyişməsində tərəf çevrilir
        bbc = {"sport": "football", "t": datetime.datetime(2026, 12, 9, 20, 0, tzinfo=UTC), "s": "live", "h": "LASK", "a": "Fenerbahce", "hs": 1, "as": 2, "min": 67,
               "ev": [["26", "g", 1, "M. Guendouzi"], ["58", "g", 0, "S. Adeniran"]]}
        other = dict(bbc, h="Fenerbahce", a="LASK", ev=[["31", "y", 1, "Ljubic"], ["26", "g", 0, "Guendouzi"]])
        doc = {"id": "cl", "teams": {"lask": {"name": "LASK"}, "fenerbahce": {"name": "Fenerbahçe"}}, "games": []}
        live = updater.match_live({"date": "2026-12-09T20:00:00+00:00", "home": "lask", "away": "fenerbahce", "played": False}, doc, [bbc, other])
        self.assertEqual(live["ev"], [["26", "g", 1, "M. Guendouzi"], ["31", "y", 0, "Ljubic"], ["58", "g", 0, "S. Adeniran"]])

    def test_card_sources_ask_each_match_at_most_once_a_minute_and_only_for_our_games(self):
        asked = []
        uefa = [{"id": "77", "status": "LIVE", "minute": {"normal": 30}, "kickOffTime": {"dateTime": "2026-11-25T20:00:00Z"},
                 "homeTeam": {"id": "1", "internationalName": "Paris Saint-Germain"}, "awayTeam": {"id": "2", "internationalName": "Roma"},
                 "score": {"total": {"home": 0, "away": 0}}},
                {"id": "78", "status": "LIVE", "minute": {"normal": 30}, "kickOffTime": {"dateTime": "2026-11-25T20:00:00Z"},
                 "homeTeam": {"id": "3", "internationalName": "Nobody FC"}, "awayTeam": {"id": "4", "internationalName": "Ghost United"}}]
        def fetch(url, timeout=None, headers=None, data=None):
            asked.append(url)
            if url.startswith(updater.UEFA_LIVE):
                return json.dumps(uefa).encode()
            if "/events" in url:
                return json.dumps([{"type": "YELLOW_CARD", "time": {"minute": 12}, "primaryActor": {"team": {"id": "2"}, "person": {"internationalName": "Pellegrini"}}}]).encode()
            return b"{}"
        hot = [("cl", json.loads((FIX / "cl.json").read_text(encoding="utf-8")))]
        now = datetime.datetime(2026, 11, 25, 20, 30, tzinfo=UTC)
        with patch.object(updater, "fetch", fetch), contextlib.redirect_stdout(io.StringIO()):
            rows = updater.card_sources(hot, now, {})
            psg = next(r for r in rows if r.get("uefa") == "77")
            self.assertEqual(psg["ev"], [["12", "y", 1, "Pellegrini"]])
            self.assertFalse(any("/78/" in u for u in asked), "liqamızda olmayan oyunun hadisələri soruşulmur")
            n = len([u for u in asked if "/events" in u])
            updater.card_sources(hot, now + datetime.timedelta(seconds=20), {})
            self.assertEqual(len([u for u in asked if "/events" in u]), n, "bir oyun dəqiqədə ən çox bir dəfə")
            updater.card_sources(hot, now + datetime.timedelta(seconds=70), {})
            self.assertEqual(len([u for u in asked if "/events" in u]), n + 1)

    def test_nothing_is_written_when_no_league_is_hot(self):
        empty = pathlib.Path(self.tmp.name) / "bos"
        with patch.object(updater, "LIVE_LEAGUE_DIR", empty):
            self.assertEqual(updater.write_live_leagues(self.leagues, [], datetime.datetime(2026, 12, 25, tzinfo=UTC)), [])
        self.assertFalse(empty.exists(), "qovluq yaranmır (testlər repoda iz qoymur)")


class FinalDueTest(unittest.TestCase):
    NOW = at(22, 12)

    def test_a_round_the_live_source_calls_finished_is_asked_after_3_minutes_not_30(self):
        waiting = [{"date": "2026-11-25T19:45:00+00:00", "played": False, "round": "17"}]
        stamp = (self.NOW - datetime.timedelta(minutes=4)).isoformat()
        self.assertFalse(updater._tsdb_round_due(waiting, stamp, self.NOW), "adi qayda: 30 dəqiqə")
        self.assertTrue(updater._tsdb_round_due(waiting, stamp, self.NOW, final=True))
        self.assertFalse(updater._tsdb_round_due(waiting, (self.NOW - datetime.timedelta(minutes=2)).isoformat(), self.NOW, final=True))
        doc = {"id": "cempionsip", "key": "2026", "groups": [{"rows": [{"p": 16}]}], "games": [dict(waiting[0], round="17"), {"date": "2026-12-20T15:00:00+00:00", "played": False, "round": "22"}]}
        stamps = {"cempionsip": {"season": "2026", "rounds": {str(r): stamp for r in range(1, 47)}}}
        plan = updater._tsdb_plan([doc], stamps, self.NOW, {"cempionsip": {"17"}})
        self.assertEqual(plan[0][3:], ("cempionsip", 17), "«bitdi» deyilən tur növbənin başındadır")

    def test_pfl_and_cups_wait_only_three_minutes_after_a_finished_game(self):
        last = (self.NOW - datetime.timedelta(minutes=4)).isoformat()
        self.assertTrue(updater._final_due({"premyer-liqa": {"12"}}, "premyer-liqa", last, self.NOW))
        self.assertFalse(updater._final_due({"premyer-liqa": {"12"}}, "premyer-liqa", (self.NOW - datetime.timedelta(minutes=1)).isoformat(), self.NOW))
        self.assertFalse(updater._final_due({}, "premyer-liqa", last, self.NOW))


class RedLineTest(unittest.TestCase):
    def test_live_league_work_stays_in_the_slow_cycle_and_off_main(self):
        import inspect
        self.assertNotIn("live_league", inspect.getsource(updater.run_fast), "qırmızı xətt 1: 60 saniyəlik dövrədə şəbəkə yoxdur")
        src = inspect.getsource(updater.update_team_pages)
        self.assertIn("live_league_rows(", src)
        self.assertIn("write_live_leagues(", src)
        self.assertEqual(updater.LIVE_LEAGUE_DIR, updater.ROOT / "canli", "data/-dan kənar: main-ə getmir, yalnız live budağına")
        self.assertTrue(updater.TSDB_LIVE.startswith("https://www.thesportsdb.com/api/v1/json/123/"), "açarsız, pulsuz")


if __name__ == "__main__":
    unittest.main()
