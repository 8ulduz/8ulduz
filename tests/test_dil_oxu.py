"""Oxunuş qapısı (sahib, 2026-11-29: «Başqa videoda COP 31 cop oxuyur və digər çoxlu səhvlər var. … Düzgün yazan və oxuyan birdəfəlik
həll tap.»): səsə hazırlıq (dil_oxu.hazirla), oxunmayan qalıq, geri dinləmənin müqayisəsi və son qapı. Yazı qapısı: tests/dil-yoxla.test.cjs.
Sabit nümunələr tests/fixtures/dil-oxunus.json-dadır: yazılış → diktorun dediyi. Yeni səhv tapılanda ora bir sətir əlavə olunur."""
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / ".github" / "scripts"))
sys.path.insert(0, str(ROOT / ".github" / "ses-server"))
import az_text  # noqa: E402
import dil_oxu as O  # noqa: E402

az_text.load_lexicon(str(ROOT / ".github" / "ses-server"))
with open(ROOT / "tests" / "fixtures" / "dil-oxunus.json", encoding="utf-8") as f:
    FIKSTUR = json.load(f)


class HazirlaTest(unittest.TestCase):
    def test_fixed_examples_are_spoken_as_recorded(self):
        """Hər sabit nümunə: yazılış → səsə gedən mətn. «COP31» və «Cop31» — «kop otuz bir», «G20» — «ci iyirmi», «F-16» — «ef on altı»."""
        self.assertGreaterEqual(len(FIKSTUR["hallar"]), 60)
        for yazi, deyilen in FIKSTUR["hallar"]:
            self.assertEqual(O.seslendir(yazi).lower(), deyilen.lower(), yazi)
            self.assertEqual(O.oxunmayan(yazi), [], yazi)

    def test_owner_example_cop31_in_every_spelling(self):
        for yazi in ("COP31", "COP 31", "Cop31", "cop31", "COP-31"):
            self.assertEqual(O.seslendir(yazi + " konfransı"), "kop otuz bir konfransı", yazi)
        self.assertEqual(O.seslendir("COP31-də"), "kop otuz birdə")
        self.assertEqual(O.seslendir("Covid-19"), "kovid on doqquz")

    def test_letter_and_number_codes_use_letter_names(self):
        self.assertEqual(O.seslendir("G20 sammiti").lower(), "ci iyirmi sammiti")
        self.assertEqual(O.seslendir("G20-nin").lower(), "ci iyirminin")
        self.assertEqual(O.seslendir("F-16-lar").lower(), "ef on altılar")
        # «5 ci» sıra sayı («beşinci») kimi oxunmamalıdır
        self.assertEqual(O.seslendir("5G şəbəkəsi").lower(), "beş ci şəbəkəsi")
        self.assertEqual(O.seslendir("2026 G20").lower(), "iki min iyirmi altı ci iyirmi")
        self.assertEqual(O.seslendir("H5N1").lower(), "eyç beş en bir")
        # iki hərf yanaşıdırsa qısaltmadır (az_text, oxunuş lüğəti); rum rəqəmi və sıra sayı əvvəlki kimidir
        self.assertEqual(O.seslendir("XII turunda"), "on ikinci turunda")
        self.assertEqual(O.seslendir("3-cü, 21-də"), "üçüncü, iyirmi birdə")
        self.assertEqual(O.seslendir("I Qarabağ müharibəsi"), "birinci Qarabağ müharibəsi")

    def test_units_fractions_and_symbols(self):
        self.assertEqual(O.seslendir("120 km/saat sürətlə"), "saatda yüz iyirmi kilometr sürətlə")
        self.assertEqual(O.seslendir("külək 15-20 m/s"), "külək saniyədə on beş iyirmi metr")
        self.assertEqual(O.seslendir("20.8 m/san-dək"), "saniyədə iyirmi tam onda səkkiz metrədək")
        self.assertEqual(O.seslendir("1/8 final mərhələsi"), "səkkizdə bir final mərhələsi")
        self.assertEqual(O.seslendir("OPEC+ ölkələri"), "opek plyus ölkələri")
        self.assertEqual(O.seslendir("24/7 işləyir"), "iyirmi dörd yeddi işləyir")
        self.assertEqual(O.oxunmayan("Qiymət 5 = 3 + 2 @ bazar"), ["+", "=", "@"])

    def test_single_letter_names_come_from_the_lexicon_file(self):
        with open(ROOT / ".github" / "ses-server" / "ses-lugat.json", encoding="utf-8") as f:
            lex = json.load(f)
        self.assertEqual(lex["tek_herf"]["G"], "ci")
        self.assertEqual(lex["tek_herf"]["F"], "ef")
        for k, v in lex["tek_herf"].items():
            self.assertTrue(len(k) == 1 and set(v) <= az_text.ALLOWED, k)
        for q in ("DTX", "HHM", "QHT", "MDB", "MMC"):
            self.assertIn(q, lex["yoxlanib"])
        for q, oxu in (("AI", "ey-ay"), ("NBA", "en-bi-ey"), ("FBI", "ef-bi-ay"), ("TRT", "te-re-te"), ("COP", "kop"), ("NATO", "nato")):
            self.assertEqual(lex["sozler"][q], oxu)


class MuqayiseTest(unittest.TestCase):
    def test_lost_word_is_found_and_spelling_noise_is_not(self):
        m = O.muqayise(O.sozler("Polis hadisə ilə bağlı araşdırma aparır"), O.sozler("polis hadisə ilə araşdırma aparır"))
        self.assertEqual([x["soz"] for x in m["iten"]], ["bağlı"])
        # Whisper-in yazı fərqləri: söz sərhədi, ə/e, q/k, x/h — səhv sayılmır
        for gozlenen, esidilen in (("Bir neçə nəfər xəsarət alıb", "birneçə nəfər xəsarət alıp"),
                                   ("Hadisə axşam saatlarında baş verib", "hadise ahşam saatlarında baş verib"),
                                   ("Nazirlik məlumat yayıb", "Nazirlik məlumat yayıb.")):
            self.assertEqual(O.muqayise(O.sozler(gozlenen), O.sozler(esidilen))["iten"], [], esidilen)
        # tam başqa cümlə
        m = O.muqayise(O.sozler("Qəzada iki nəfər xəsarət alıb"), O.sozler("deprem sonucu onlarca bina yıkıldı"))
        self.assertGreaterEqual(len(m["iten"]), 2)
        # qısa söz («və», «bu») yoxlanmır
        self.assertEqual(O.muqayise(O.sozler("O və bu gəlib"), O.sozler("gəlib"))["iten"], [])

    def test_sentences_are_listened_in_packets_and_a_lost_word_goes_to_its_sentence(self):
        sr = 16000
        cum = [("Polis hadisə ilə bağlı araşdırma aparır.", 0, 5 * sr), ("Yanğın söndürülüb.", 6 * sr, 9 * sr), ("Nazirlik məlumat yayıb.", 26 * sr, 30 * sr)]
        self.assertEqual(O.paketle(cum, sr), [[0, 1], [2]])
        self.assertEqual(O.paketle(cum, sr, 1e9), [[0, 1, 2]])

        class Sax:
            def esit(self, pcm, sr):
                return "polis hadisə ilə araşdırma aparır yanğın söndürülüb" if len(pcm) > 2 * 5 * 16000 else "nazirlik məlumat yayıb"

        r = O.paket_yoxla(Sax(), b"\x00\x00" * (30 * sr), sr, cum)
        self.assertEqual([[x["soz"] for x in c["iten"]] for c in r], [["bağlı"], [], []])
        self.assertEqual([c["soz"] for c in r], [6, 2, 3])

    def test_numbers_and_abbreviations_are_compared_as_spoken(self):
        # hərf-hərf oxunan qısaltma bir sözdür: bütöv itəndə görünsün («yüz qırx PUA ilə» → «yüz qırx ilə»)
        self.assertEqual(O.sozler("FHN 34 nəfəri xilas edib"), ["feheen", "otuz", "dörd", "nəfəri", "xilas", "edib"])
        m = O.muqayise(O.sozler("Rusiya Ukraynaya 140 PUA ilə hücum edib"), O.sozler("rusiya ukraynaya yüz qırx ilə hücum edib"))
        self.assertEqual([x["soz"] for x in m["iten"]], ["peua"])
        self.assertEqual(O.muqayise(O.sozler("ABŞ və BMT bəyanat yayıb"), O.sozler("abş və bmt bəyanat yayıb"))["iten"], [], "Whisper qısaltmanı hərflə yazır")
        self.assertEqual(O.muqayise(O.sozler("COP31 başa çatıb"), O.sozler("kop otuz bir başa çatıb"))["iten"], [])


class SonQapiTest(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp()
        self.meta = os.path.join(self.d, "video.json")
        self.hesabat = os.path.join(self.d, "dinleme.json")

    def yaz(self, meta, hesabat=None):
        with open(self.meta, "w", encoding="utf-8") as f:
            json.dump(meta, f, ensure_ascii=False)
        if hesabat is not None:
            with open(self.hesabat, "w", encoding="utf-8") as f:
                json.dump(hesabat, f, ensure_ascii=False)
        elif os.path.exists(self.hesabat):
            os.remove(self.hesabat)

    def test_clean_voice_passes_and_lost_word_stops_the_video(self):
        meta = {"lang": "az", "oxunan": ["Polis hadisə ilə bağlı araşdırma aparır.", "COP31 başa çatıb."]}
        temiz = {"model": "large-v3-turbo", "soz": 9, "yukleme_s": 12.0, "dinleme_s": 30.0, "ses_s": 31.0,
                 "cumleler": [{"metn": meta["oxunan"][0], "esidilen": "polis hadisə ilə bağlı araşdırma aparır", "iten": [], "soz": 6}]}
        self.yaz(meta, temiz)
        sebeb, qeyd = O.yoxla(self.meta, self.hesabat)
        self.assertEqual(sebeb, [])
        self.assertTrue(any("dinləmə: large-v3-turbo, 1 cümlə, 9 söz, itən 0" in q for q in qeyd))
        self.assertEqual(O.main(["yoxla", self.meta, self.hesabat, "0", "son"]), 0)
        pis = dict(temiz, cumleler=[{"metn": meta["oxunan"][0], "esidilen": "polis hadisə ilə araşdırma aparır", "soz": 6,
                                     "iten": [{"soz": "bağlı", "pay": 0.0, "esidilen": ""}]}])
        self.yaz(meta, pis)
        sebeb, _ = O.yoxla(self.meta, self.hesabat)
        self.assertEqual(len(sebeb), 1)
        self.assertIn("səsdə «bağlı» eşidilmir", sebeb[0])
        # kod 4: iş axını səsi başqa yazılışla bir dəfə də hazırlayır; ikinci dəfə («son») yenə 4 — video getmir
        self.assertEqual(O.main(["yoxla", self.meta, self.hesabat, "0"]), 4)
        self.assertEqual(O.main(["yoxla", self.meta, self.hesabat, "0", "son"]), 4)

    def test_unreadable_symbol_stops_the_video_and_a_failed_tool_is_reported(self):
        self.yaz({"lang": "az", "oxunan": ["Nəticə 3 = 3 oldu."]})
        self.assertEqual(O.main(["yoxla", self.meta, self.hesabat, "0", "son"]), 1)
        # səs dinlənməyib (alət işləmədi): qeyd — video gedir; VIDEO_DINLE_SERT=1 ilə getmir
        self.yaz({"lang": "az", "oxunan": ["Polis araşdırma aparır."]}, {"xeta": "ModuleNotFoundError: faster_whisper"})
        sebeb, qeyd = O.yoxla(self.meta, self.hesabat)
        self.assertEqual(sebeb, [])
        self.assertTrue(any("səs dinlənmədi" in q for q in qeyd))
        os.environ["VIDEO_DINLE_SERT"] = "1"
        try:
            self.assertEqual(len(O.yoxla(self.meta, self.hesabat)[0]), 1)
        finally:
            del os.environ["VIDEO_DINLE_SERT"]
        # başqa dilin videosu: qapı azərbaycancadır
        self.yaz({"lang": "xx", "oxunan": ["3 = 3"]})
        self.assertEqual(O.yoxla(self.meta, None)[0], [])

    def test_background_listening_writes_a_report_only_for_the_latest_job(self):
        class Sax:
            ad, yukleme_s, dinleme_s, ses_s = "sınaq", 0.0, 0.0, 0.0

            def esit(self, pcm, sr):   # iki cümlə bir paketdədir (≤ 28 s)
                return "polis araşdırma aparır yanğın söndürülüb"

        import wave
        wav, isf = os.path.join(self.d, "s.wav"), os.path.join(self.d, "dinleme-is.json")
        with wave.open(wav, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(16000)
            w.writeframes(b"\x00\x00" * 16000)
        with open(isf, "w", encoding="utf-8") as f:
            json.dump({"no": "1", "sr": 16000, "motor": "babek", "cumleler": [["Polis araşdırma aparır.", 0, 8000], ["Yanğın söndürülüb.", 8000, 16000]]}, f)
        asl = O.Dinleyici
        O.Dinleyici = Sax
        try:
            O.dinle(isf, wav, self.hesabat)
            with open(self.hesabat, encoding="utf-8") as f:
                h = json.load(f)
            self.assertEqual([h["no"], h["model"], len(h["cumleler"]), h["soz"]], ["1", "sınaq", 2, 5])
            # səs yenidən hazırlanıb (yeni tapşırıq): köhnə prosesin hesabatı yazılmır
            os.remove(self.hesabat)
            with open(isf, encoding="utf-8") as f:
                job = json.load(f)
            kohne = os.path.join(self.d, "kohne.json")
            with open(kohne, "w", encoding="utf-8") as f:
                json.dump(job, f)
            job["no"] = "2"
            with open(isf, "w", encoding="utf-8") as f:
                json.dump(job, f)
            O.dinle(isf, wav, self.hesabat)
            with open(self.hesabat, encoding="utf-8") as f:
                self.assertEqual(json.load(f)["no"], "2")
        finally:
            O.Dinleyici = asl
        # model yüklənməsə hesabatda «xeta» olur (qapı «dinlənmədi» yazır)

        class Sinir:
            def __init__(self):
                raise RuntimeError("model yoxdur")

        O.Dinleyici = Sinir
        try:
            O.dinle(isf, wav, self.hesabat)
            with open(self.hesabat, encoding="utf-8") as f:
                self.assertIn("model yoxdur", json.load(f)["xeta"])
        finally:
            O.Dinleyici = asl

    def test_video_voice_uses_the_prepared_text(self):
        """video_ses.py səsə gedən mətni dil_oxu.hazirla-dan keçirir və dinləməni arxa planda başladır."""
        src = (ROOT / ".github" / "scripts" / "video_ses.py").read_text(encoding="utf-8")
        self.assertIn("parts = [dil_oxu.hazirla(p) for p in parts]", src)
        self.assertIn("dil_oxu.baslat(pcm, sr, cumleler, hesabat, motor)", src)
        self.assertIn('os.environ.get("VIDEO_DINLE") != "0"', src)
        # saytın «Dinlə» səsi (az_text.py) dəyişməyib: qayda yalnız videonun səsindədir
        self.assertEqual(az_text.for_voice("G20 sammiti"), "G iyirmi sammiti")


if __name__ == "__main__":
    unittest.main()
