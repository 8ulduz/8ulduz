"""X-dən videolu xəbərlər (oz_x.py): növbə faylının qapıları (qırmızı xətt 2 və 4), video sətri və səhifəsi, dərc hissəsi ilə
uyğunluq. Şəbəkə yoxdur: modul yalnız fayl oxuyur. Repodakı növbə faylının (oz_x.json) hər sətri də burada yoxlanır."""
import datetime
import html
import json
import pathlib
import tempfile
import unittest
import unittest.mock

import oz_derc as d
import oz_xeber as ox
import oz_x as xm

ROOT = pathlib.Path(__file__).resolve().parent.parent
BAKU = ox.BAKU
ON = {"OZ_DERC": "1"}
VIDEO = "https://video.twimg.com/amplify_video/2113713055204831233/vid/avc1/720x1280/F4uJ5K30z0ONv8ck.mp4?tag=29"
POSTER = "https://pbs.twimg.com/amplify_video_thumb/2113713055204831233/img/dHETMcQ37j8Te88z.jpg"


def at(day, h=12, m=0):
    return datetime.datetime(2026, 11, day, h, m, tzinfo=BAKU)


def no_net(url, **kw):
    raise OSError("şəbəkə yoxdur")


def row(**kw):
    base = {"id": "2113713074157164306", "date": "2026-11-19", "slot": "14:10", "kind": "x-idman",
            "title": "Qalatasaray məşqində yeni transferlər ilk dəfə topa toxunub",
            "lead": "Qalatasarayın yeni transferləri komandanın məşqinə ilk dəfə qatılıb. Klub məşqdən 2 dəqiqəlik video paylaşıb.",
            "body": ["Məşq 3 qrupda keçib, futbolçular sonda kiçik meydanda oynayıblar."],
            "handle": "GalatasaraySK", "post": "https://x.com/GalatasaraySK/status/2113713074157164306",
            "video": VIDEO, "poster": POSTER, "w": 720, "h": 1280,
            "src": ["Yeni transferlerimiz ilk antrenmanına çıktı. 3 grup halinde yapılan çalışmanın 2 dakikalık özeti."]}
    base.update(kw)
    return base


class Tmp(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = pathlib.Path(tmp.name)

    def queue(self, rows, v=1, name="novbe.json"):
        path = self.tmp / name
        path.write_text(json.dumps({"v": v, "items": rows}, ensure_ascii=False), encoding="utf-8")
        return path


class CheckTest(unittest.TestCase):
    def test_good_row_passes(self):
        self.assertIsNone(xm.check(row()))
        self.assertIsNone(xm.check(row(handle="galatasaraysk")), "hesab adı böyük-kiçik hərfə həssas deyil")

    def test_account_post_and_media_must_be_the_known_forms(self):
        cases = {
            "hesab cədvəldə yoxdur": [row(handle="thshaber", post="https://x.com/thshaber/status/2113713074157164306")],
            "post ünvanı": [row(post="https://x.com/Fenerbahce/status/2113713074157164306"),
                            row(post="https://x.com/GalatasaraySK/status/2113713074157164307"),
                            row(post="https://twitter.com/GalatasaraySK/status/2113713074157164306"),
                            row(post="https://x.com/GalatasaraySK/status/2113713074157164306?s=20")],
            "video ünvanı": [row(video="https://video.twimg.com/a/b.m3u8"), row(video="http://video.twimg.com/a/b.mp4"),
                             row(video="https://evil.example/video.twimg.com/a.mp4"), row(video='https://video.twimg.com/a"onerror=x.mp4'),
                             row(video="https://video.twimg.com:8443/a/b.mp4"), row(video="")],
            "poster ünvanı": [row(poster="https://example.org/a.jpg"), row(poster="https://pbs.twimg.com/a b.jpg")],
            "w və h": [row(w=0), row(h=99999), row(w="720"), row(h=True)],
            "id yararsızdır": [row(id="abc"), row(id="0123456")],
        }
        for want, rows in cases.items():
            for r in rows:
                why = xm.check(r)
                self.assertIsNotNone(why, r)
                self.assertIn(want, why, r)

    def test_red_line_azerbaijan_topic_from_a_foreign_account_is_dropped(self):
        for kw in ({"src": ["Is your nation competing in Baku? Karabağ maçı öncesi son antrenman."]},
                   {"src": ["Azerbaycan Cumhurbaşkanı Aliyev ile görüştü, 2 ülke anlaştı."]},
                   {"body": ["Komanda Bakıda 3 qrupda məşq edib, sonda kiçik meydanda oynayıb."]},
                   {"lead": "Qalatasarayın yeni transferləri Azərbaycandan gələn qonaqlarla 2 dəqiqəlik məşq keçib."}):
            self.assertEqual(xm.check(row(**kw)), "xarici mənbə, Azərbaycan mövzusu", kw)

    def test_text_gates_of_the_world_queue_apply(self):
        self.assertIn("rəqəm", xm.check(row(body=["Məşq 4 qrupda keçib, futbolçular sonda kiçik meydanda oynayıblar."])))
        self.assertIn("nisbi gün", xm.check(row(body=["Məşq bu gün 3 qrupda keçib, futbolçular sonda kiçik meydanda oynayıb."])))
        self.assertIn("nida", xm.check(row(body=["Məşq 3 qrupda keçib! Futbolçular sonda kiçik meydanda oynayıblar."])))
        self.assertIn("nöqtə", xm.check(row(title="Qalatasaray məşqində yeni transferlər ilk dəfə topa toxunub!")))
        self.assertIn("başlığın", xm.check(row(title="Qısa")))
        self.assertIn("mətn 1–4", xm.check(row(body=["Məşq 3 qrupda keçib və futbolçular sonda oynayıb."] * 5)))
        self.assertIn("src", xm.check(row(src=[])))
        self.assertIn("slot", xm.check(row(slot="06:59")))
        self.assertIn("növ", xm.check(row(kind="dunya-kosmos")))


class ItemsTest(Tmp):
    def test_item_carries_video_poster_size_and_credit(self):
        path = self.queue([row()])
        got = xm.items(ROOT, at(19), path=path)
        self.assertEqual(len(got), 1)
        it = got[0]
        self.assertTrue(it["worth"])
        self.assertEqual(it["key"], "x-2113713074157164306")
        self.assertEqual((it["video"], it["image"], it["vw"], it["vh"]), (VIDEO, POSTER, "720", "1280"))
        self.assertEqual(it["credit"], "Qalatasaray (X, @GalatasaraySK)")
        self.assertEqual(it["link"], "https://x.com/GalatasaraySK/status/2113713074157164306")
        self.assertEqual(it["topic"], "video")
        self.assertEqual(xm.items(ROOT, at(21), path=path), [], "pəncərədən sonra qayıtmır")
        self.assertEqual(xm.items(ROOT, at(19), done={"x-2113713074157164306"}, path=path), [])

    def test_rejected_and_duplicate_rows(self):
        path = self.queue([row(handle="thshaber"), row(id="2113713074157164399", post="https://x.com/GalatasaraySK/status/2113713074157164399"),
                           row(id="2113713074157164399", post="https://x.com/GalatasaraySK/status/2113713074157164399")])
        got = xm.items(ROOT, at(19), path=path)
        self.assertEqual([g["worth"] for g in got], [False, True])
        self.assertIn("hesab", got[0]["why"])

    def test_row_and_page_play_the_video_without_a_referrer(self):
        it = xm.items(ROOT, at(19), path=self.queue([row()]))[0]
        r = d.row(it, at(19, 14, 10))
        self.assertTrue(r["video"])
        self.assertEqual(r["xv"], {"u": VIDEO, "w": 720, "h": 1280})
        self.assertEqual(r["imageUrl"], POSTER)
        self.assertEqual(r["category"], "idman")
        p = d.page(it, r)
        self.assertIn('<meta name="referrer" content="no-referrer" />', p)
        self.assertIn(f'<video controls playsinline preload="none" width="720" height="1280" src="{html.escape(VIDEO, quote=True)}" poster="{POSTER}"></video>', p)
        self.assertNotIn("<img", p)
        self.assertEqual(p.count("<script"), 1, "X skripti yoxdur, yalnız JSON-LD")
        self.assertIn('Mənbə: <a href="https://x.com/GalatasaraySK/status/2113713074157164306" rel="noopener">Qalatasaray (X, @GalatasaraySK)</a>', p)

    def test_rows_without_a_safe_video_stay_plain(self):
        base = {"key": "k", "title": "Başlıq", "lead": "Giriş.", "body": ["Mətn."], "topic": "idman", "credit": "c", "link": "https://example.org/"}
        for bad in ({"video": "https://example.org/a.mp4", "vw": "720", "vh": "1280"}, {"video": VIDEO, "vw": "x", "vh": "1"},
                    {"video": VIDEO, "vw": "720", "vh": "99999"}, {"video": VIDEO.replace("?tag", '"?tag'), "vw": "720", "vh": "1280"}, {}):
            r = d.row({**base, **bad}, at(19))
            self.assertFalse(r["video"], bad)
            self.assertNotIn("xv", r)
            self.assertNotIn('name="referrer"', d.page({**base, **bad}, r))

    def test_publisher_cycle_keeps_the_video_fields(self):
        q = self.queue([row()])
        orig = xm.NOVBE
        xm.NOVBE = q
        try:
            res = d.cycle(self.tmp, at(19, 14, 15), fetch=no_net, env=ON, mods=[("oz_x", xm)])
        finally:
            xm.NOVBE = orig
        self.assertEqual((res["errors"], res["blocked"]), ([], []))
        self.assertEqual([p["title"] for p in res["published"]], [row()["title"]])
        rows = json.loads((self.tmp / "data" / "oz" / "xeberler.json").read_text(encoding="utf-8"))["articles"]
        self.assertEqual(rows[0]["xv"]["u"], VIDEO)
        page = (self.tmp / "xeber" / rows[0]["id"] / "index.html").read_text(encoding="utf-8")
        self.assertIn("<video ", page)


class RepoQueueTest(unittest.TestCase):
    def test_every_row_in_the_repo_queue_passes_its_gates(self):
        doc = json.loads((ROOT / "oz_x.json").read_text(encoding="utf-8"))
        self.assertEqual(doc.get("v"), 1)
        for r, why in xm.rows():
            self.assertIsNone(why, r.get("id"))


class TablesTest(unittest.TestCase):
    def test_module_is_in_the_publisher_tables(self):
        self.assertIn("oz_x", [n for n, _ in ox.FAZA3])
        self.assertIn("oz_x", d.modules())
        self.assertEqual(d.QAYDA["oz_x"], {"done": "hamisi", "gelecek": "vaxtinda", "sorgu": 0})
        self.assertEqual(d.MOVZU_HEDD["video"], (8, 8))
        want = {"x-idman": "idman", "x-dunya": "dunya", "x-elm": "tehsil", "x-maraqli": "dunya", "x-transfer": "idman"}   # x-transfer: sahib 2026-11-19
        self.assertEqual({k: d.category({"kind": k, "topic": t}) for k, t in xm.NOVLER.items()}, want)
        sh = (ROOT / ".github" / "scripts" / "pipeline.sh").read_text(encoding="utf-8")
        line = [l for l in sh.splitlines() if "oz_x.py" in l]
        self.assertEqual(len(line), 1)
        self.assertTrue(line[0].startswith("CODE_FILES=") and "oz_x.py oz_x.json" in line[0], "modul və növbə faylı birlikdə köçürülür")
        self.assertEqual(xm.NOVBE, ROOT / "oz_x.json")

    def test_module_sends_no_requests_and_lists_only_primary_accounts(self):
        src = (ROOT / "oz_x.py").read_text(encoding="utf-8")
        self.assertNotIn("urlopen", src)
        self.assertNotIn("fetch(", src)
        calls = []
        xm.items(ROOT, at(19), fetch=lambda *a, **k: calls.append(a))
        self.assertEqual(calls, [])
        self.assertNotIn("thshaber", {h.lower() for h in xm.HESABLAR}, "başqasının videosunu paylaşan hesab yoxdur")



CAP = "Usta plastik borulardan rəf düzəldir"


def media(when, n=0):
    """X videosunun ünvanı: media nömrəsi «when» vaxtında yüklənmiş kimi (snowflake)."""
    mid = ((int(when.timestamp() * 1000) - 1288834974657) << 22) + n
    return f"https://video.twimg.com/amplify_video/{mid}/vid/avc1/720x1280/F4uJ5K30z0ONv8ck.mp4?tag=29"


def reel(**kw):
    base = {"id": "2123096874748186946", "handle": "TamirveTadilat", "post": "https://x.com/TamirveTadilat/status/2123096874748186946",
            "video": VIDEO, "poster": POSTER, "w": 720, "h": 1280, "at": "2026-11-19T08:00:00+00:00",
            "src": ["Pvc borulardan yapabilecekleriniz sınırlı değildir."], "c": CAP}
    base.update(kw)
    return base


def event(n, when, **kw):
    """Hadisə videosu (FoxNews): n — paylaşımın sıra nömrəsi, when — paylaşımın və videonun vaxtı."""
    pid = str(2123096874748186000 + n)
    return reel(id=pid, handle="FoxNews", post=f"https://x.com/FoxNews/status/{pid}", video=media(when, n), at=when.isoformat(),
                src=["Storm hits the coast, thousands without power."], c="Sahilə güclü fırtına çatıb, minlərlə ev işıqsız qalıb", **kw)


class ReelsTest(unittest.TestCase):
    """Qısa videolar (sahib, 2026-11-19): yazısız video lenti. Qırmızı xətt 2: Azərbaycan mövzusu düşür."""
    NOW = datetime.datetime(2026, 11, 19, 10, 0, tzinfo=datetime.timezone.utc)

    def write(self, rows):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        path = pathlib.Path(tmp.name) / "oz_x.json"
        path.write_text(json.dumps({"v": 1, "items": [], "reels": rows}), encoding="utf-8")
        return path

    def test_good_reel_and_gates(self):
        self.assertIsNone(xm.reel_check(reel()))
        # Cədvəldə olmayan hesab (thshaber 2026-11-24-dən Videolentdədir, sahibin göstərişi ilə; burada başqa yad hesab).
        bad = {"hesab": reel(handle="yadhesab123", post="https://x.com/yadhesab123/status/2123096874748186946"),
               "post": reel(post="https://x.com/TamirveTadilat/status/1"),
               "video": reel(video="https://evil.example/a.mp4"), "poster": reel(poster="https://evil.example/a.jpg"),
               "ölçü": reel(w=True), "vaxt": reel(at="2026-11-19 08:00"),
               "Azərbaycan": reel(src=["Bakü'de çekilen görüntüler"]), "Azərbaycan 2": reel(src=["Azerbaijan team arrives"])}
        for name, row in bad.items():
            self.assertIsNotNone(xm.reel_check(row), name)

    def test_reels_output_is_text_free_newest_first_and_recent(self):
        rows = [reel(), reel(id="2123096874748186947", post="https://x.com/TamirveTadilat/status/2123096874748186947", at="2026-11-19T09:00:00+00:00"),
                reel(id="2123096874748186948", post="https://x.com/TamirveTadilat/status/2123096874748186948", at="2026-11-10T09:00:00+00:00"),
                reel(id="2123096874748186949", post="https://x.com/TamirveTadilat/status/2123096874748186949", src=["Karabağ maçı"]), reel()]
        rows[1]["video"] = VIDEO.replace("2113713055204831233", "2113713055204831234")   # başqa video: açar media nömrəsidir
        out = xm.reels(self.NOW, path=self.write(rows))
        self.assertEqual([r["id"] for r in out], ["2123096874748186947", "2123096874748186946"], "köhnə, Azərbaycan mövzulu və təkrar düşür")
        self.assertEqual(set(out[0]), {"id", "a", "n", "m", "u", "i", "w", "h", "t", "q", "c"}, "mətn (src) sayta çıxmır; m: mövzu, q: sinif, c: izah")
        self.assertEqual(out[0]["n"], "Tamir & Tadilat")

    def test_first_degree_sources_are_marked_in_the_reels(self):
        """Sahib 2026-11-20: birinci dərəcəli maraqlı hadisə mənbələri lentdə «p» ilə (lent.js hər mövzuda əvvəl göstərir)."""
        row = reel(id="2123096874748186950", handle="TheFigen_", post="https://x.com/TheFigen_/status/2123096874748186950", src=["Silky smooth turn."],
                   video=media(self.NOW - datetime.timedelta(hours=3)), c="Sürücü dar döngəni maşınla hamar keçir")
        out = {r["id"]: r for r in xm.reels(self.NOW, path=self.write([reel(), row]))}
        self.assertEqual(out["2123096874748186950"].get("p"), 1)
        self.assertNotIn("p", out["2123096874748186946"])

    def test_class_and_caption_reach_the_site_azerbaijan_and_armenia_never(self):
        """Sahib 2026-11-22: 60% hadisə, 40% usta işi; «mənası başa düşülməyən videolar olmasın» — qısa izah."""
        cap = reel(id="2123096874748186951", post="https://x.com/TamirveTadilat/status/2123096874748186951", sinif="u",
                   c="Usta qırılmış plastik borunu lehimlə bərpa edir")
        old = reel(id="2123096874748186952", post="https://x.com/TamirveTadilat/status/2123096874748186952",
                   video=media(self.NOW - datetime.timedelta(days=40)))
        out = {r["id"]: r for r in xm.reels(self.NOW, path=self.write([cap, old]))}
        self.assertEqual(out["2123096874748186951"]["c"], "Usta qırılmış plastik borunu lehimlə bərpa edir")
        self.assertEqual(out["2123096874748186951"]["q"], "u")
        self.assertEqual(out["2123096874748186952"]["q"], "u", "sinifsiz köhnə sətir: hesabın əsas sinfi; usta işinin videosu köhnə ola bilər")
        self.assertNotIn("src", out["2123096874748186951"], "paylaşımın mətni sayta çıxmır")
        bad = {"Azərbaycan izahda": reel(c="Bakıda çəkilmiş maraqlı görüntülər"),
               "Ermənistan izahda": reel(c="Yerevanda keçirilən paraddan görüntülər"),
               "Ermənistan mətndə": reel(src=["Armenian army parade footage"]),
               "qısa izah": reel(c="Bax"), "keçid": reel(c="Ətraflı: https://example.com/a burada"),
               "sinif": reel(sinif="x")}
        for name, row in bad.items():
            self.assertIsNotNone(xm.reel_check(row), name)
        self.assertIsNone(xm.reel_check(reel(sinif="h", c="Yeni elektromobil ilk dəfə yolda sınaqdan keçirilir")))

    def test_news_videos_go_without_a_caption_when_none_was_written(self):
        """Sahib 2026-11-23: «İzah olmasa belə … siyasət arxa qapı videoları maraqlı hadisə videoları yoxdur. Alınmırsa izah lazım deyil.»"""
        fresh = self.NOW - datetime.timedelta(hours=2)
        bare = event(53, fresh)
        bare.pop("c")
        out = xm.reels(self.NOW, path=self.write([bare, event(54, fresh)]))
        self.assertEqual(sorted(r["id"] for r in out), ["2123096874748186053", "2123096874748186054"])
        self.assertNotIn("c", next(r for r in out if r["id"] == "2123096874748186053"))

    def test_the_most_watched_reach_the_site_with_their_count_empty_ones_do_not(self):
        """Sahib 2026-11-23: «20-80 yaş arası ən çox baxılan videolar olsun. boş boş videolardır indi əksəriyyəti»."""
        when = self.NOW - datetime.timedelta(hours=1)
        later = (when + datetime.timedelta(minutes=30)).isoformat()
        hot, empty, unknown = event(91, when, v=1500000, l=40000, rp=9000, vt=later), event(92, when, v=9000), event(93, when)
        young = event(95, when, v=9000, vt=later)
        out = {r["id"]: r for r in xm.reels(self.NOW, path=self.write([hot, empty, unknown, young]))}
        self.assertEqual(out["2123096874748186091"]["v"], 1500000, "baxış sayı sayta çıxır (lent.js sıralayır)")
        self.assertNotIn("2123096874748186092", out, "sayı vaxtı bilinmir, köhnə sayılır: 9 min «boş»dur")
        self.assertIn("2123096874748186095", out, "yarım saatlıq videonun 9 mini həddi keçir: baxış yaşla artır")
        self.assertNotIn("v", out["2123096874748186093"], "sayı hələ bilinməyən köhnə sətir qalır, lent onu sona qoyur")
        self.assertGreater(xm.popularity({"v": 100, "l": 10, "rp": 1}), xm.popularity({"v": 300}), "bəyənən və paylaşan baxandan ağırdır")
        for k, bad in (("v", -1), ("l", "çox"), ("rp", True), ("vt", "dünən")):
            self.assertIsNotNone(xm.reel_check(reel(**{k: bad})), k)
        steps = [n for _, n in xm.REEL_MIN_VIEWS["h"]]
        self.assertEqual(steps, sorted(steps), "hədd yaşla artır")
        self.assertGreaterEqual(steps[-1], 30000, "12 saatdan sonra hadisə videolarının yuxarı yarısı (median ~45 min)")
        self.assertEqual(xm.min_views({"handle": "FoxNews", "at": "2026-11-19T00:00:00+00:00", "vt": "2026-11-19T05:00:00+00:00"}), 15000)
        craft = reel(id="2123096874748186094", post="https://x.com/TamirveTadilat/status/2123096874748186094", at=when.isoformat(), v=6700)
        self.assertEqual([r["id"] for r in xm.reels(self.NOW, path=self.write([craft]))], ["2123096874748186094"],
                         "usta işi az baxılır (TamirveTadilat median 6,7 min): onun həddi aşağıdır")
        self.assertTrue(xm.empty({"handle": "TamirveTadilat", "v": 2000}))

    def test_rules_without_gemini_safety_and_craft_from_the_text(self):
        for t in ("Big win at Roobet casino tonight", "WARNING: graphic content", "Canlı bahis için tıkla", "OnlyFans link in bio",
                  "HASSAS: Kavgada bıçaklanan genç", "Rainbet code DAILY", "Çocuğa istismar şüphelisi tutuklandı"):
            self.assertTrue(xm.unsafe_text(t), t)
        for t in ("Drone strike hits a tank near the front line", "Macron and Trump share an awkward handshake", "Rescuers pull a dog from the flood"):
            self.assertFalse(xm.unsafe_text(t), t)
        for t in ("How it's made: copper pots", "Restoring a rusty 1950s lathe", "Ahşap masa yapımı", "Fabrikada cam üretimi"):
            self.assertTrue(xm.usta_text(t), t)
        self.assertFalse(xm.usta_text("Fans celebrate the late winner"))

    def test_a_retired_account_never_reaches_the_feed(self):
        """2026-11-23: CrazyClips_ öz videolarında kazino reklamı verirdi. Növbədə qalan sətirləri lentə çıxmır."""
        when = self.NOW - datetime.timedelta(hours=1)
        row = reel(id="2123096874748186980", handle="CrazyClips_", post="https://x.com/CrazyClips_/status/2123096874748186980",
                   video=media(when, 80), at=when.isoformat(), c="Gözlənilməz və maraqlı an")
        self.assertIsNone(xm.reel_check(row))
        self.assertEqual(xm.reels(self.NOW, path=self.write([row])), [])
        self.assertIn("CrazyClips_", xm.CIXAN)

    def test_an_old_clip_reposted_today_is_not_a_fresh_event(self):
        """Sahib 2026-11-22: «həm yeni, həm maraqlı hadisələr». X media nömrəsi videonun yüklənmə vaxtıdır: 2026-11-23 lentində
        videoların 9%-i illər əvvəlki klipin təzə paylaşımı idi (wonderofscience, 2022-07-13). Usta işinə bu hədd yoxdur."""
        now, today = self.NOW, (self.NOW - datetime.timedelta(hours=1)).isoformat()
        self.assertEqual(xm.video_at(media(now - datetime.timedelta(days=2))).date(), (now - datetime.timedelta(days=2)).date())
        old_event = event(61, now - datetime.timedelta(hours=1))
        old_event["video"] = media(now - datetime.timedelta(days=xm.REEL_VIDEO_DAYS, hours=1), 61)
        new_event = event(62, now - datetime.timedelta(hours=1))
        old_craft = reel(id="2123096874748186063", post="https://x.com/TamirveTadilat/status/2123096874748186063", at=today,
                         video=media(now - datetime.timedelta(days=400), 63))
        ids = [r["id"] for r in xm.reels(now, path=self.write([old_event, new_event, old_craft]))]
        self.assertEqual(sorted(ids), ["2123096874748186062", "2123096874748186063"])
        self.assertGreaterEqual(xm.REEL_VIDEO_DAYS, 1)
        self.assertLessEqual(xm.REEL_VIDEO_DAYS, xm.REELS_DAYS)

    def test_the_same_video_in_two_posts_or_sizes_is_one_video(self):
        """2026-11-23: lentdə 32 video iki dəfə idi (eyni media başqa paylaşımda). Açar media nömrəsidir (lent.js vkey ilə eyni)."""
        when = self.NOW - datetime.timedelta(hours=2)
        a, b = event(71, when), event(72, when + datetime.timedelta(minutes=5))
        b["video"] = a["video"].replace("720x1280", "480x852").replace("?tag=29", "?tag=12")
        self.assertEqual(xm.video_key(a["video"]), xm.video_key(b["video"]))
        self.assertEqual([r["id"] for r in xm.reels(self.NOW, path=self.write([a, b]))], ["2123096874748186072"], "ən təzə paylaşım qalır")
        self.assertEqual(xm.video_key("https://video.twimg.com/a/vid/1.mp4?tag=1"), "https://video.twimg.com/a/vid/1.mp4")

    def test_craft_is_forty_percent_of_the_feed_when_there_is_enough(self):
        """Sahib 2026-11-22: 60% hadisə, 40% usta işi. 2026-11-23: lentin 1000 videosunun 109-u (11%) usta işi idi — fayl ən təzə 1000
        videonu götürürdü, usta işi isə az gəlir. İndi usta işi bütün həftədən, hadisə ən təzəsindən."""
        now = self.NOW
        events = [event(i, now - datetime.timedelta(minutes=i)) for i in range(1, 1301)]
        crafts = [reel(id=str(2123096874748190000 + i), post=f"https://x.com/TamirveTadilat/status/{2123096874748190000 + i}",
                       at=(now - datetime.timedelta(hours=12 + i)).isoformat(), video=media(now - datetime.timedelta(days=30), 9000 + i)) for i in range(150)]
        out = xm.reels(now, path=self.write(events + crafts))
        self.assertEqual(len(out), xm.REELS_MAX)
        self.assertEqual(sum(r["q"] == "u" for r in out), 150, "az olan usta işinin hamısı qalır, 2 gündən köhnə olsa da")
        many = crafts + [reel(id=str(2123096874748195000 + i), post=f"https://x.com/TamirveTadilat/status/{2123096874748195000 + i}",
                              at=(now - datetime.timedelta(hours=1, minutes=i)).isoformat(), video=media(now, 20000 + i)) for i in range(600)]
        out = xm.reels(now, path=self.write(events + many))
        self.assertEqual(sum(r["q"] == "u" for r in out), round(xm.REELS_MAX * xm.USTA_PAY), "çox olanda 40%")
        self.assertEqual([r["t"] for r in out], sorted((r["t"] for r in out), reverse=True), "ən yenisi əvvəl")
        self.assertEqual(len(xm.reels(now, path=self.write(crafts))), 150, "hadisə yoxdursa usta işi tək qalır")

    def test_the_queue_keeps_craft_for_the_whole_week(self):
        """x_yazici növbə faylını keep_reels ilə kəsir: əvvəl son 1000 sətir qalırdı və usta işi 2 günə silinirdi."""
        now = self.NOW
        events = [event(i, now - datetime.timedelta(minutes=i)) for i in range(1, 1501)]
        craft = reel(id="2123096874748199999", post="https://x.com/TamirveTadilat/status/2123096874748199999",
                     at=(now - datetime.timedelta(days=6)).isoformat())
        bare = event(1501, now)
        bare.pop("c")
        old = event(1502, now - datetime.timedelta(days=xm.REELS_DAYS, hours=1))
        kept = xm.keep_reels([craft, old, bare] + events, now)
        self.assertIn(craft, kept, "6 günlük usta işi qalır")
        self.assertIn(bare, kept, "izahsız sətir də qalır (sahib 2026-11-23: «Alınmırsa izah lazım deyil»)")
        self.assertNotIn(old, kept)
        self.assertEqual(len(kept), xm.REELS_KEEP)
        self.assertEqual(kept[:2], [craft, bare], "sıra qorunur")
        self.assertEqual(kept[2:], events[:xm.REELS_KEEP - 2], "ən köhnə hadisələr düşür")

    def test_updater_writes_reels_through_the_policy_gate(self):
        import updater
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        out_dir = pathlib.Path(tmp.name)
        path = self.write([reel(at=datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"))])
        orig = xm.NOVBE
        try:
            xm.NOVBE = path
            with unittest.mock.patch.object(updater, "ROOT", out_dir), unittest.mock.patch.object(updater.content_policy, "enforce", wraps=updater.content_policy.enforce) as gate:
                updater.write_reels(xm.reels(datetime.datetime.now(datetime.timezone.utc)))
            self.assertTrue(gate.called, "qırmızı xətt 2: sətirlər content_policy.enforce-dan keçir")
        finally:
            xm.NOVBE = orig
        doc = json.loads((out_dir / "data" / "reels.json").read_text(encoding="utf-8"))
        self.assertEqual([r["id"] for r in doc["items"]], ["2123096874748186946"])

    def test_a_module_that_fails_to_load_leaves_the_published_reels_alone(self):
        """Kod auditi 2026-11-29: oz_derc.reels yüklənmə xətasını udub boş siyahı qaytarırdı, updater.write_reels onu yazırdı və
        data/reels.json (1000 video) boşalırdı. İndi xəta qalxır, update_own_news onu tutur və fayl olduğu kimi qalır."""
        import builtins
        import contextlib
        import io
        import os
        import sys
        import oz_derc
        import updater
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = pathlib.Path(tmp.name)
        (root / "data").mkdir()
        before =json.dumps({"updatedAt": "2026-11-29T00:00:00+00:00", "items": [{"id": "2123096874748186946"}]})
        (root / "data" / "reels.json").write_text(before, encoding="utf-8")
        real = builtins.__import__

        def broken(name, *args, **kw):
            if name == "oz_x":
                raise ModuleNotFoundError("No module named 'oz_x'")
            return real(name, *args, **kw)

        saved = sys.modules.pop("oz_x")
        try:
            with unittest.mock.patch.object(builtins, "__import__", broken):
                with self.assertRaises(ModuleNotFoundError):
                    oz_derc.reels(self.NOW)
                with unittest.mock.patch.object(updater, "ROOT", root), unittest.mock.patch.dict(os.environ, {updater.OWN_FLAG: "1"}), \
                        unittest.mock.patch.object(oz_derc, "cycle", return_value={}), contextlib.redirect_stdout(io.StringIO()) as out:
                    updater.update_own_news()
        finally:
            sys.modules["oz_x"] = saved
        self.assertIn("qısa video: ModuleNotFoundError", out.getvalue(), "xəta jurnalda görünür")
        self.assertEqual((root / "data" / "reels.json").read_text(encoding="utf-8"), before, "fayl boşalmır")

    def test_repo_reels_are_valid(self):
        for row in xm.load_reels():
            self.assertIsNone(xm.reel_check(row), row.get("id"))



class AzBalTest(unittest.TestCase):
    """Azərbaycan maraq balı (sahib, 2026-12-01: «Çoxbaxılan seçimini də dəyişmək lazımdır. Dünyada çox izlənənlə Azərbaycanda çox
    izlənən fərqlidir»): lentin sətrində «z» — Azərbaycan çəkisi (mövzu × hesab × istiqamət × yerli siqnal). Cədvəl yoxdursa yazılmır."""
    NOW = datetime.datetime(2026, 11, 19, 10, 0, tzinfo=datetime.timezone.utc)
    AZ = {"at": "2026-11-19T05:00:00Z", "m": {"xeber": 1.1, "idman": 0.8, "maraqli": 1.5}, "ist": {"qeza": 1.7, "polis": 1.2}}

    def write(self, rows, az=None):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        path = pathlib.Path(tmp.name) / "oz_x.json"
        path.write_text(json.dumps({"v": 1, "items": [], "reels": rows, **({"az": az} if az is not None else {})}), encoding="utf-8")
        return path

    def fox(self, n, **kw):
        return event(n, self.NOW - datetime.timedelta(hours=5), v=400000, **kw)

    def z(self, rows, az):
        return {r["id"]: r.get("z", "yoxdur") for r in xm.reels(self.NOW, path=self.write(rows, az))}

    def test_without_the_table_no_weight_is_written(self):
        rows = [self.fox(i) for i in range(3)]
        self.assertEqual(set(self.z(rows, None).values()), {"yoxdur"}, "cədvəl yoxdur: sıra əvvəlki kimi")
        for broken in ({}, {"m": {}}, {"m": []}, {"m": {"xeber": -1}}, {"m": {"xeber": True}}, {"m": {"xeber": "1.2"}}, []):
            self.assertEqual(set(self.z(rows, broken).values()), {"yoxdur"}, repr(broken))
        self.assertEqual(xm.movzu("FoxNews"), "xeber")

    def test_the_weight_is_topic_times_account_times_direction_times_local_signal(self):
        rows = [self.fox(1), self.fox(2, ist="qeza"), self.fox(3, ist="polis"), self.fox(4, ist=""), self.fox(5, ist="cedvelde-yoxdur")]
        out = self.z(rows, self.AZ)
        self.assertEqual([out[r["id"]] for r in rows], [1.1, 1.87, 1.32, 1.1, 1.1], "mövzu × istiqamət; istiqaməti olmayan və tanınmayan — 1")
        az = {**self.AZ, "a": {"FoxNews": 0.5}, "y": {rows[1]["id"]: 1.6}}
        out = self.z(rows, az)
        self.assertEqual((out[rows[0]["id"]], out[rows[1]["id"]]), (0.55, 1.5), "1,1 × 0,5 və 1,1 × 0,5 × 1,7 × 1,6; hesab adı hərf fərqinə baxmır")
        # Cədvəldə olmayan mövzu 1 sayılır (saytda görünür; sosial seçimdə mövzu icazəsi ayrıca qapıdır).
        other = reel(id="2123096874748187001", handle="TheFigen_", post="https://x.com/TheFigen_/status/2123096874748187001",
                     video=media(self.NOW - datetime.timedelta(hours=3), 77), at=(self.NOW - datetime.timedelta(hours=3)).isoformat(),
                     src=["Silky smooth turn."], c="Sürücü dar döngəni maşınla hamar keçir", v=90000, ist="qeza")
        self.assertEqual(self.z([other], {"m": {"xeber": 1.1}, "ist": {"qeza": 1.7}})[other["id"]], 1.7)

    def test_the_weight_is_bounded_and_does_not_need_a_view_count(self):
        rows = [self.fox(1), self.fox(2)]
        rows[1].pop("v")
        self.assertEqual(self.z(rows, self.AZ)[rows[1]["id"]], 1.1, "çəki baxış sayından asılı deyil")
        huge = self.z(rows, {**self.AZ, "a": {"foxnews": 999999}, "y": {rows[0]["id"]: 999999}})
        self.assertEqual(huge[rows[0]["id"]], xm.AZ_Z_HED[1])
        self.assertEqual(self.z(rows, {"m": {"xeber": 0.000000001}})[rows[0]["id"]], xm.AZ_Z_HED[0])

    def test_a_partly_rated_window_does_not_reorder_anything(self):
        """2026-12-01, canlıda: yeni seçilən 10 videonun hamısı 4 bal aldı, növbədəki 944 video balsız qaldı — 8–70 min baxışlı on video
        «Çox baxılan»da milyonluqlardan önə keçdi. Pillə yalnız 48 saatlıq pəncərənin ən azı 80%-i qiymətləndiriləndə işləyir."""
        az = {**self.AZ, "mq": {"1": 0.000001, "2": 0.001, "3": 1, "4": 1000, "5": 1000000}}
        rows = [self.fox(i, mq=4) for i in range(1, 4)] + [self.fox(i) for i in range(4, 11)]
        self.assertEqual(xm.mq_ehate(rows, self.NOW), 0.3)
        self.assertEqual(set(self.z(rows, az).values()), {1.1}, "əhatə 30%: bal yığılır, sıraya təsir etmir")
        for r in rows[3:8]:
            r["mq"] = 3
        self.assertEqual(xm.mq_ehate(rows, self.NOW), 0.8)
        out = self.z(rows, az)
        self.assertEqual((out[rows[0]["id"]], out[rows[4]["id"]], out[rows[9]["id"]]), (1100.0, 1.1, 1.1), "əhatə 80%: pillə işləyir")
        # Pəncərədən köhnə sətirlər əhatəyə sayılmır (onlar bir də qiymətləndirilmir).
        old = [event(50 + i, self.NOW - datetime.timedelta(hours=60), v=400000) for i in range(20)]
        self.assertEqual(xm.mq_ehate(rows + old, self.NOW), 0.8)
        self.assertEqual(xm.mq_ehate([], self.NOW), 0.0)

    def test_the_site_row_carries_the_weight_but_not_the_direction_name(self):
        out = xm.reels(self.NOW, path=self.write([self.fox(1, ist="qeza", mq=4, ms="polis anı")], self.AZ))
        self.assertEqual(out[0]["z"], 1.87)
        for k in ("ist", "mq", "ms"):
            self.assertNotIn(k, out[0], "istiqamətin adı, maraq balı və səbəbi növbə faylında qalır, sayta yalnız çəki gedir")

    def test_the_interest_score_is_a_tier_a_higher_score_always_leads(self):
        """Koordinatorun qərarı (2026-12-01): məzmun siqnalı — Gemini-nin maraq balı (1–5). Sahibin 82 min baxışlı seçimi (çiyələk
        ferması) milyonluq adi videodan öndə olmalıdır: balın çəkisi pillədir (1000 qat), pillənin içində sıra baxış balı ilədir."""
        az = {**self.AZ, "mq": {"1": 0.000001, "2": 0.001, "3": 1, "4": 1000, "5": 1000000}}
        rows = [self.fox(1, mq=5), self.fox(2, mq=4), self.fox(3, mq=3), self.fox(4, mq=2), self.fox(5, mq=1), self.fox(6)]
        out = self.z(rows, az)
        self.assertEqual([out[r["id"]] for r in rows], [1100000.0, 1100.0, 1.1, 0.0011, 0.0000011, 1.1], "balsız video 3 kimi sayılır (əhatə 5/6)")
        # Sıra (lent.js top: baxış × z × √nisbət): 82 min baxışlı 5-lik video 4 mln baxışlı 4-lükdən öndədir.
        self.assertGreater(82000 * out[rows[0]["id"]], 4000000 * 3.16 * out[rows[1]["id"]])
        self.assertGreater(100000 * out[rows[1]["id"]], 2000000 * 3.16 * out[rows[2]["id"]])
        # Cədvəldə maraq çəkiləri yoxdursa bal sıraya təsir etmir; pozuq bal sətri lentə buraxmır.
        self.assertEqual(self.z(rows, self.AZ)[rows[0]["id"]], 1.1)
        for bad in ({"mq": 0}, {"mq": 6}, {"mq": "5"}, {"mq": True}, {"mq": 4.0}, {"ms": 5}, {"ms": "x" * 121}):
            self.assertIsNotNone(xm.reel_check(self.fox(9, **bad)), repr(bad))
        self.assertIsNone(xm.reel_check(self.fox(9, mq=5, ms="Çində torpaqsız çiyələk ferması — yenilik")))


def transfer_row(**kw):
    base = {"id": "2123096874748186950", "date": "2026-11-19", "slot": "15:10", "kind": "x-transfer",
            "title": "Transfer: Real Madrid Çuameni ilə müqaviləni 2030-cu ilədək uzadıb",
            "lead": "Fabrizio Romano-nun məlumatına görə, Real Madrid Orelyen Çuameni ilə yeni uzunmüddətli müqavilə imzalayıb.",
            "body": ["Bildirilir ki, yeni müqavilə 2030-cu ilin iyununadək qüvvədə olacaq."],
            "handle": "FabrizioRomano", "post": "https://x.com/FabrizioRomano/status/2123096874748186950",
            "src": ["Aurelien Tchouameni has signed new long term deal at Real Madrid until June 2030."]}
    base.update(kw)
    return base


class TransferTest(unittest.TestCase):
    """Sahib, 2026-11-19: X-in transfer xəbərləri (Romano, Moretto …) Transfer bölməsinə: videosuz, başlıqda «transfer»."""

    def test_text_only_transfer_row_is_valid_and_lands_in_sport(self):
        self.assertIsNone(xm.check(transfer_row()))
        self.assertIsNone(xm.check(transfer_row(poster=POSTER)), "şəkil varsa pbs.twimg.com")
        it = xm.item(transfer_row(), at(19).date())
        self.assertEqual((it["video"], it["image"], it["topic"]), ("", "", "transfer"))
        self.assertIn("x-transfer", d.BOLME_NOV)
        self.assertEqual(d.BOLME_NOV["x-transfer"], "idman")
        self.assertIn("transfer", d.MOVZU_HEDD)

    def test_gates(self):
        bad = {"başlıqda transfer yoxdur": transfer_row(title="Real Madrid Çuameni ilə müqaviləni 2030-cu ilədək uzadıb"),
               "yad şəkil": transfer_row(poster="https://evil.example/a.jpg"),
               "Azərbaycan mövzusu": transfer_row(src=["Qarabağ signs a new striker until June 2030."]),
               "mənbədə olmayan rəqəm": transfer_row(body=["Bildirilir ki, müqavilə 2031-ci ilədək qüvvədə olacaq."]),
               "video hesabı videosuz": transfer_row(kind="x-idman")}
        for name, r in bad.items():
            self.assertIsNotNone(xm.check(r), name)
        self.assertEqual(xm.credit("FabrizioRomano"), "Fabrizio Romano (X, @FabrizioRomano)")


class VideolentQusurTest(unittest.TestCase):
    """Koordinator, 2026-12-01 (Videolent «Çox baxılan» canlı qüsurları): türkcə başlıq, eyni hekayənin üç videosu, TamirveTadilat
    «yemek»də, kadra uyğun olmayan izah."""
    NOW = datetime.datetime(2026, 11, 19, 10, 0, tzinfo=datetime.timezone.utc)

    def write(self, rows):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        path = pathlib.Path(tmp.name) / "oz_x.json"
        path.write_text(json.dumps({"v": 1, "items": [], "reels": rows}), encoding="utf-8")
        return path

    def test_a_turkish_caption_never_reaches_the_feed(self):
        for c in ("Muş'ta oto galerinin önündeki araçlarla hatıra fotoğrafı çektiren aileye araba hediye edilecek.",
                  "Türkiye'nin en pahalı ve lezzetli balığının ustalıkla nasıl temizlendiği gösterildi.",
                  "Dusan Vlahovic derbi sonrası Galatasaraylı futbolcuları tebrik ediyor.",
                  "İsrailli Bakan Ben Gvir, Filistinli mahkumun avukatına saldırıyor ve kaçıyor."):
            self.assertTrue(xm.turkce(c), c)
        for c in ("Muşda avtosalonun qarşısından keçən ailə satışdakı avtomobillərlə şəkil çəkdirib.",
                  "Andoni İraola'nın Liverpula qarşı vurduğu ilk derbi qolu matça damğa vurdu.",   # tək nişan: silinmir
                  "39 yaşlı Nordin Amrabat qol vurmağa davam edir.", "Neymar karyerasında 500-cü qolunu vurdu.", CAP, ""):
            self.assertFalse(xm.turkce(c), c)
        tr = "Muş'ta oto galerinin önündeki araçlarla fotoğraf çektiren aileye araba hediye edilecek."
        out = xm.reels(self.NOW, path=self.write([reel(c=tr, ru="Семье из Муша подарят автомобиль.")]))
        self.assertEqual(len(out), 1, "video qalır")
        self.assertNotIn("c", out[0], "türkcə izah lentə getmir")
        self.assertEqual(out[0]["ru"], "Семье из Муша подарят автомобиль.", "rus izahı qalır")

    def test_one_story_shows_once_the_most_viewed(self):
        """Muş avtosalon hekayəsi üç hesabdan üç video idi (gusholderhaber 452 min, bosunatiklama 474 min, bpthaber 54 min). Qrupu
        X yazıçısının işi yazır («hk», videolent-yoxla.cjs); lent qrupdan ən çox baxılanı göstərir — burada hesablama yoxdur."""
        t = lambda h: (self.NOW - datetime.timedelta(hours=h)).isoformat(timespec="seconds")
        def one(n, v, hk=None, **kw):
            pid = str(2127324041245839700 + n)
            return reel(id=pid, post=f"https://x.com/TamirveTadilat/status/{pid}", video=media(self.NOW - datetime.timedelta(hours=n), n),
                        at=t(n), v=v, sinif="u", **({"hk": hk} if hk else {}), **kw)
        hk = "2127324041245839701"
        rows = [one(1, 452570, hk), one(2, 474397, hk), one(3, 54378, hk), one(4, 10000), one(5, 20000, "2127324041245839705")]
        out = xm.reels(self.NOW, path=self.write(rows))
        self.assertEqual(sorted(r["v"] for r in out), [10000, 20000, 474397], "qrupdan biri — ən çox baxılan; tək qrup və qrupsuz qalır")
        self.assertNotIn("hk", out[0], "qrup nişanı sayta getmir")
        # Ən çox baxılan «boş» və ya köhnə klipdirsə qrupun növbəti videosu göstərilir (hekayə itmir).
        rows[1]["video"] = media(self.NOW - datetime.timedelta(days=10), 2)
        rows[1]["sinif"] = "h"
        self.assertIn(452570, [r["v"] for r in xm.reels(self.NOW, path=self.write(rows))])
        for bad in ({"hk": 5}, {"hk": "abc"}, {"cd": 0}, {"cd": "1"}, {"cd": True}, {"mv": "2"}, {"mv": 0}):
            self.assertIsNotNone(xm.reel_check(reel(**bad)), repr(bad))
        self.assertIsNone(xm.reel_check(reel(hk=hk, cd=1, ctr="köhnə türkcə izah")))

    def test_repair_videos_are_technique_and_wrong_captions_are_not_shown(self):
        self.assertEqual(xm.movzu("TamirveTadilat"), "texnika", "boru və laminat təmiri «yemek» deyil")
        bad = "2127734459692953764"   # NoContextHumans: izah «böyük təmiri kiçik toxunuşla…», kadrda dəmiryol keçidində Lamborghini
        self.assertIn(bad, xm.IZAH_SIL)
        rows = [reel(id=bad, post=f"https://x.com/TamirveTadilat/status/{bad}", c="Böyük təmiri kiçik bir toxunuşla həll edən faydalı video.",
                     en="A useful video showing how a major repair was turned into a quick fix.")]
        out = xm.reels(self.NOW + datetime.timedelta(days=5), path=self.write(rows))
        self.assertEqual([sorted(k for k in ("c", "ru", "en") if k in r) for r in out], [[]], "video izahsız göstərilir")
        # 2026-12-01, iş 46733725896: yenidən yazılmış izah da mətndən idi («Usta böyük təmir işini kiçik bir toxunuşla həll edir») —
        # bu üç video yenidən yazılsa da («cy») izahsız göstərilir.
        rows[0].update(cy=1, cd=2, c="Usta böyük təmir işini kiçik bir toxunuşla həll edir.")
        out = xm.reels(self.NOW + datetime.timedelta(days=5), path=self.write(rows))
        self.assertNotIn("c", out[0])
        self.assertNotIn("2127467198440497496", xm.IZAH_SIL, "Sportsnet düzəldi: yeni izah göstərilir")

    def test_no_apostrophe_between_a_name_and_its_suffix(self):
        """Koordinator, 2026-12-01: canlıda «Başakşehir'de», «Samsun'da», «İraola'nın», «Jakobs'a» — Azərbaycan yazısında apostrof yoxdur."""
        for raw, good in (("Başakşehir'de ambulansa yol verməyən sürücü cəzalandırılıb.", "Başakşehirdə ambulansa yol verməyən sürücü cəzalandırılıb."),
                          ("Samsun'da futbolçu hakimə hücum edib.", "Samsunda futbolçu hakimə hücum edib."),
                          ("Andoni İraola'nın Liverpula qarşı qolu.", "Andoni İraolanın Liverpula qarşı qolu."),
                          ("Azarkeş Jakobs’a tüpürüb.", "Azarkeş Jakobsa tüpürüb."),
                          ("Ankara’nın Mamak rayonunda qəza.", "Ankaranın Mamak rayonunda qəza."),
                          ("Netflix-in «Devil's Plan» şousu və Dave & Buster’s məkanı.", "Netflix-in «Devil's Plan» şousu və Dave & Buster’s məkanı."),
                          ("O'Neal oyunu tərk edib.", "O'Neal oyunu tərk edib."), ("", "")):
            self.assertEqual(xm.apostrof(raw), good, raw)
        out = xm.reels(self.NOW, path=self.write([reel(c="Samsun'da usta plastik borulardan rəf düzəldir")]))
        self.assertEqual(out[0]["c"], "Samsunda usta plastik borulardan rəf düzəldir", "lentə apostrofsuz gedir")


if __name__ == "__main__":
    unittest.main()


class Maraq10Test(unittest.TestCase):
    """Koordinator, 2026-12-01 axşam: maraq balı 1–10, bərabər balda sahibin seçimlərinə oxşarlıq; sahibin seçimləri redaksiya siyahısında."""
    NOW = datetime.datetime(2026, 11, 19, 10, 0, tzinfo=datetime.timezone.utc)

    def test_the_ten_point_score_and_the_owners_list(self):
        self.assertEqual([xm.bal10(r) for r in ({"mb": 9}, {"mq": 5}, {"mq": 4}, {"mq": 3}, {"mb": 6, "mq": 2}, {}, {"mb": 11}, {"mq": 9})],
                         [9, 9, 7, 5, 6, None, None, None], "yeni «mb» üstündür; köhnə 1–5 çevrilir")
        self.assertEqual(len(xm.SAHIB_SECIM), 18, "ilk 5 + yeni 13 (puma öz xəbər videomuzdur)")
        for bad in ({"mb": 0}, {"mb": "9"}, {"o": 101}, {"o": -1}, {"o": 5.5}):
            self.assertIsNotNone(xm.reel_check(reel(**bad)), repr(bad))
        az = {"m": {}, "a": {}, "ist": {}, "y": {}, "mq": {"1": 1e-6, "2": 1e-3, "3": 1.0, "4": 1e3, "5": 1e6}}
        pick = sorted(xm.SAHIB_SECIM)[0]
        self.assertEqual([xm.az_ceki({"handle": "X", "mb": b}, az) for b in (10, 9, 8, 6, 3, 1)], [1e6, 1e6, 1000.0, 1.0, 0.001, 1e-6])
        self.assertEqual(xm.az_ceki({"id": pick, "handle": "X", "mb": 3}, az), 1e6, "sahibin seçimi — ən yuxarı pillə")
        self.assertEqual(xm.az_ceki({"id": pick, "handle": "X", "mb": 3}, az, sahib=False), 0.001, "ölçü üçün — modelin öz balı")

    def test_most_watched_orders_by_score_then_similarity_then_views(self):
        t = lambda h: (self.NOW - datetime.timedelta(hours=h)).isoformat(timespec="seconds")
        v = lambda i, b, o, n, c="İzah": {"id": str(i), "a": f"A{i}", "t": t(3), "v": n, "z": 1, "b": b, "o": o, **({"c": c} if c else {})}
        items = [v(1, 6, 90, 1000), v(2, 6, 40, 9000000), v(3, 9, 10, 500), v(4, 6, 92, 5000), v(5, 9, 60, 100)]
        self.assertEqual([x["id"] for x in xm.cox_baxilan(items, self.NOW)], ["5", "3", "4", "1", "2"],
                         "əvvəl bal; bərabər balda oxşarlıq (5 xallıq addım: 90 və 92 bir addımdır — orada baxış); sonra baxış")
        self.assertEqual([x["id"] for x in xm.cox_baxilan([v(1, 9, 90, 10, ""), v(2, 5, 0, 10)], self.NOW)], ["2", "1"], "izahsız video ilk 30-da deyil")
        self.assertEqual([x["id"] for x in xm.cox_baxilan([{**v(1, 10, 100, 10, ""), "s": 1}, v(2, 5, 0, 10)], self.NOW)], ["1", "2"],
                         "sahibin əl seçimi izahsız da ilk yerlərdədir")
