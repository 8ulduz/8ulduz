"""movzu.py: idman xəbərinin mövzu etiketləri (tp) — sahib 2026-12-09: «xəbər gələn anda avtomatik araşdırıb düzgün yerə göndərsin»."""
import json, pathlib, re, sys, tempfile, unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
import movzu  # noqa: E402


def _root(names=None):
    d = pathlib.Path(tempfile.mkdtemp())
    (d / "data/futbol").mkdir(parents=True)
    index = {"leagues": [
        {"id": "ispaniya", "sport": "football"}, {"id": "turkiye", "sport": "football"}, {"id": "italiya", "sport": "football"},
        {"id": "rusiya", "sport": "football"}, {"id": "ispaniya-kuboku", "sport": "football", "cup": True},
        {"id": "ml-a", "sport": "football", "nat": True}]}
    files = {
        "ispaniya": {"real-madrid": {"name": "Real Madrid"}, "barcelona": {"name": "Barcelona"}, "real-betis": {"name": "Real Betis"}},
        "turkiye": {"galatasaray": {"name": "Galatasaray"}, "yeni-takim-fk": {"name": "Yeni Takım FK"}},
        "italiya": {"inter-milan": {"name": "Inter Milan", "short": "Inter"}, "ac-milan": {"name": "AC Milan"}},
        "rusiya": {"dynamo-moscow": {"name": "Dynamo Moscow"}},
        "ispaniya-kuboku": {"club-franciscain": {"name": "TEC"}},
        "ml-a": {"fransa": {"name": "Fransa"}},
    }
    (d / "data/futbol/index.json").write_text(json.dumps(index))
    for lid, teams in files.items():
        (d / f"data/futbol/{lid}.json").write_text(json.dumps({"id": lid, "teams": teams}))
    if names is not None:
        (d / movzu.NAMES_FILE).write_text(json.dumps({"teams": names}, ensure_ascii=False))
    return d


class CommonWords(unittest.TestCase):
    def test_place_and_palace_names_are_not_clubs(self):
        # 2026-12-25: «Buta Palace»də keçirilən yarışın xəbəri Crystal Palace-ın səhifəsinə düşmüşdü
        root = _root({"crystal-palace": {"q": "Q19467", "ad": ["Palace"]}, "aston-villa": {"q": "Q18711", "ad": ["Villa"]}, "nottingham-forest": {"q": "Q19490", "ad": ["Forest"]}})
        (root / "data/futbol/ispaniya.json").write_text(json.dumps({"id": "ispaniya", "teams": {"crystal-palace": {"name": "Crystal Palace"}, "aston-villa": {"name": "Aston Villa"}, "nottingham-forest": {"name": "Nottingham Forest"}}}))
        lex = movzu.build(root)
        for title in ("“Buta Palace”də boks turniri keçiriləcək", "“Villa” komandası futbol turnirində", "“Forest” kubokunda futbol finalı"):
            self.assertFalse({"crystal-palace", "aston-villa", "nottingham-forest"} & set(movzu.tags(title, "", lex)), title)
        self.assertIn("crystal-palace", movzu.tags("“Kristal Palas” və Crystal Palace futbol klubu", "", lex))


class TopicTags(unittest.TestCase):
    def setUp(self):
        self.root = _root({"ac-milan": {"q": "Q1543", "ad": ["Милан", "Milan"]}, "dynamo-moscow": {"q": "Q1", "ad": ["Динамо Москва"]}})
        self.lex = movzu.build(self.root)

    def tag(self, title, summary=""):
        return movzu.tags(title, summary, self.lex)

    def test_new_league_team_is_found_without_code_change(self):
        # Liqa faylına düşən komanda heç bir əl siyahısı olmadan tanınır
        self.assertIn("yeni-takim-fk", self.tag("Yeni Takım 3 futbolçu ilə müqavilə imzaladı"))
        self.assertEqual(self.tag("Galatasaray'ın yeni transferi İstanbul'a geldi"), ["transfer", "galatasaray"])

    def test_suffixes_az_tr_ru(self):
        self.assertIn("barcelona", self.tag("Holann Barselonaya keçmək istəyir"))
        self.assertIn("barcelona", self.tag("Мендеш подготовил почву для двух трансферов «Барселоны»"))
        self.assertIn("galatasaray", self.tag("Qalatasarayın hücumçusu"))
        self.assertIn("ac-milan", self.tag("Аморим рассказал о планах «Милана» на зимнее окно"))

    def test_names_found_by_research_are_used(self):
        self.assertIn("dynamo-moscow", self.tag("«Динамо Москва» обыграло ЦСКА"))
        self.assertNotIn("dynamo-moscow", self.tag("«Динамо» Киев победило"))  # tək «Динамо» bir neçə klubun adıdır

    def test_longer_name_wins(self):
        tp = self.tag("Inter Milan Barselonanı məğlub etdi")
        self.assertIn("inter-milan", tp)
        self.assertNotIn("ac-milan", tp)
        self.assertEqual(self.tag("Real Betis Komo ilə heç-heçə etdi")[:1], ["real-betis"])

    def test_common_and_cup_or_national_names_do_not_tag(self):
        self.assertEqual(self.tag("Real ulduzunu satır"), [])  # «Real» tək ümumi sözdür
        self.assertEqual(self.tag("TEC qrupunun yeni albomu"), [])  # kubokun aşağı liqa komandası lüğətdə deyil
        self.assertEqual(self.tag("Fransa prezidenti çıxış etdi"), [])  # milli yarış komandası etiket vermir

    def test_quoted_ambiguous_names(self):
        self.assertEqual(self.tag("Sabah oyun olacaq"), [])
        self.assertIn("sabah", self.tag("«Sabah» «Qarabağ»a qalib gəldi"))

    def test_transfer_needs_sport_context(self):
        self.assertEqual(self.tag("Hürmüz Boğazı'nda petrol transferi yapan iki tankerde yangın çıktı"), [])
        self.assertEqual(self.tag("Bankacılık işlemlerinde 2027 hesapları: İşte transfer ücretleri ve POS"), [])
        self.assertEqual(self.tag("CNN Türk: WhatsApp (IP üzerinden ses transferi) uygulamalarına genişliyor"), [])
        self.assertEqual(self.tag("Neftçi qış transfer pəncərəsində iki futbolçu alacaq")[:1], ["transfer"])
        self.assertEqual(self.tag("Лукаку хочет покинуть клуб", "Трансфер возможен зимой")[:1], ["transfer"])
        self.assertIn("transfer", self.tag("Barcelona bonservisle forvet aldı"))

    def test_basketball(self):
        self.assertIn("basketbol", self.tag("Avroliqa: Fənərbaxça qalib gəldi"))

    def test_tag_rows_sport_tags_and_section_topics(self):
        rows = [{"category": "idman", "title": "Barcelona qalib gəldi", "tp": ["köhnə"]},
                {"category": "idman", "title": "Tennis: yarımfinal"}, {"category": "gundem", "title": "Barcelona şəhərində yağış", "tp": ["x"]}]
        movzu.tag_rows(rows, self.root)
        self.assertEqual(rows[0]["tp"], ["barcelona"])
        self.assertNotIn("tp", rows[1])
        petrol = [{"category": "idman", "title": "Hürmüz Boğazı'nda petrol transferi yapan tanker"}]
        movzu.tag_rows(petrol, self.root)
        self.assertEqual(petrol[0]["tp"], [])  # «transfer» sözü var, server transfer saymır: sayt sözə baxmasın
        self.assertEqual(rows[2]["tp"], ["hava"], "başqa bölmədə köhnə etiket atılır, alt bölmə yazılır (2026-12-10)")

    def test_broken_lexicon_keeps_feed(self):
        rows = [{"category": "idman", "title": "Barcelona"}]
        bad = pathlib.Path(tempfile.mkdtemp())
        (bad / "data/futbol").mkdir(parents=True)
        (bad / "data/futbol/index.json").write_text("{bozuq")
        self.assertIs(movzu.tag_rows(rows, bad), rows)  # qırmızı xətt 1: lüğət yoxdursa sətirlər olduğu kimi gedir


class Research(unittest.TestCase):
    def test_wikidata_names_are_stored_once(self):
        root = _root()
        calls = []

        def fake(url):
            calls.append(url)
            if "wbsearchentities" in url:
                return {"search": [{"id": "Q99", "description": "Spanish football club"}]}
            return {"entities": {"Q99": {"labels": {"ru": {"value": "Реал Бетис"}, "az": {"value": "Real Betis"}},
                                         "aliases": {"ru": [{"value": "Бетис"}]}}}}

        n = movzu.research(root, fetch_json=fake, now=1000, limit=100)
        self.assertEqual(n, 8)  # yalnız klub liqalarının komandaları (kubok və milli yarış deyil)
        store = json.loads((root / movzu.NAMES_FILE).read_text())
        self.assertIn("Реал Бетис", store["teams"]["real-betis"]["ad"])
        calls.clear()
        self.assertEqual(movzu.research(root, fetch_json=fake, now=2000), 0)  # tapılanlar yenidən soruşulmur
        self.assertEqual(calls, [])

    def test_without_pipeline_flag_no_network_and_no_file(self):
        # CI 2026-12-09: yavaş dövrə testləri real ROOT ilə işləyir — araşdırma şəbəkəyə getməməli, data/-ya yazmamalı
        import os
        root = _root()
        os.environ.pop("MOVZU_ARASDIR", None)
        self.assertEqual(movzu.research(root), 0)
        self.assertFalse((root / movzu.NAMES_FILE).exists())
        sh = (pathlib.Path(__file__).resolve().parent.parent / ".github/scripts/pipeline.sh").read_text(encoding="utf-8")
        self.assertIn("export MOVZU_ARASDIR=1", sh)

    def test_network_error_stops_quietly(self):
        root = _root()

        def boom(url):
            raise OSError("şəbəkə")

        self.assertEqual(movzu.research(root, fetch_json=boom, now=1), 0)


class UpdaterWiring(unittest.TestCase):
    def test_oil_transfer_is_not_sport(self):
        import updater
        # 2026-12-09: Yeni Şafak-ın tanker xəbəri «transfer» sözünə görə İdmana düşmüşdü
        self.assertNotEqual(updater.categorize("Hürmüz Boğazı'nda petrol transferi yapan iki tankerde yangın çıktı", "", "tr"), "İdman")
        self.assertEqual(updater.categorize("Galatasaray'ın yeni transferi İstanbul'a geldi", "", "tr"), "İdman")

    def test_tagging_runs_before_policy_gate_and_in_archive(self):
        src = (pathlib.Path(__file__).resolve().parent.parent / "updater.py").read_text(encoding="utf-8")
        tag, gate = src.index("articles = movzu.tag_rows(articles, ROOT) if movzu else articles"), src.index("articles, dropped = content_policy.enforce(articles)")
        self.assertLess(tag, gate)
        self.assertIn('"tp")', src[src.index("ARCHIVE_FIELDS = "):][:200])
        self.assertIn("update_topic_names, update_archive", src)  # şəbəkə sorğusu yalnız yavaş dövrədə


if __name__ == "__main__":
    unittest.main()


# ------------------------------------------------------------------ bölmələrin alt bölmələri (sahib 2026-12-10)
def test_section_topics_group_real_headlines():
    cases = [
        ("gundem", "Bakıda yük və minik avtomobili toqquşdu, sürücü xəsarət alıb", {"hadise", "neqliyyat"}),
        ("gundem", "Sabah güclü külək və yağış gözlənilir", {"hava"}),
        ("gundem", "Hava limanında uçuşlar təxirə salındı", {"neqliyyat"}),
        ("iqtisadiyyat", "Dünya birjaları: S&P 500 0,01% yüksəlib, Dow Jones 0,01% enib", {"birja"}),
        ("iqtisadiyyat", "Azərbaycanın qeyri-neft sektoru üzrə ixracı 20 faizdən çox artıb", {"neft", "ticaret"}),
        ("dunya", "Tramp İranla müharibəyə tələsmir", {"abs", "yaxin-serq"}),
        ("dunya", "Çində yeni qanun qəbul edildi", {"asiya"}),
        ("sosial", "Sabah Bakı, Sumqayıt, Abşeron üzrə pensiyalar ödəniləcək", {"pensiya"}),
        ("prezident", "Birinci vitse-prezident Mehriban Əliyeva tədbirdə iştirak edib", {"mehriban-eliyeva"}),
        ("tehsil", "Bu məktəbdə 23 şagird sinifdən-sinfə keçirilməyib", {"mekteb"}),
    ]
    for cat, title, want in cases:
        assert set(movzu.section_tags(cat, title, "")) >= want, (cat, title, movzu.section_tags(cat, title, ""))
    assert "asiya" not in movzu.section_tags("dunya", "Cinayət işi açılıb", ""), "«çin» «cinayət»i tutmur"
    assert "hava" not in movzu.section_tags("gundem", "Hava limanında yeni terminal", ""), "hava limanı Hava deyil"
    assert "kommunal" not in movzu.section_tags("gundem", "Sual-cavab: yeni qayda", ""), "«su$» tam sözdür"
    assert movzu.section_tags("idman", "Qarabağ qalib gəldi", "") == []


def test_tag_rows_writes_section_tags_only_when_found():
    rows = [{"category": "dunya", "title": "Putin Kiyevə səfər etmədi"}, {"category": "dunya", "title": "Bu gün", "tp": ["köhnə"]},
            {"category": "bolgeler", "title": "Quba"}]
    movzu.tag_rows(rows, ROOT_TMP())
    assert rows[0]["tp"] == ["rusiya-ukrayna"] and "tp" not in rows[1] and "tp" not in rows[2]


def ROOT_TMP():
    import tempfile
    return pathlib.Path(tempfile.mkdtemp())


def test_section_topics_match_the_site_module():
    """assets/bolme.js-dəki ad və etiketlər SECTION_TOPICS ilə eynidir (sayt çipi serverin etiketi ilə süzür)."""
    js = (pathlib.Path(movzu.__file__).parent / "assets" / "bolme.js").read_text(encoding="utf-8")
    body = js[js.index("export const TABS = {"):js.index("};", js.index("export const TABS = {"))]
    site = {}
    for m in re.finditer(r"(\w+): \[((?:\[\"[^\"]+\", \"[^\"]+\"\],?\s*)+)\]", body):
        site[m.group(1)] = re.findall(r"\[\"([^\"]+)\", \"([^\"]+)\"\]", m.group(2))
    server = {cat: [(slug, label) for slug, label, _w, _n in topics] for cat, topics in movzu.SECTION_TOPICS.items()}
    assert site == server
