"""Videonun səs qrupu və oxunuş sınağı (.github/scripts/video_qrup.py; sahib, 2026-11-29). Whisper və ffmpeg burada işləmir: qərar təmiz funksiyadır."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".github", "scripts"))
import video_qrup as Q  # noqa: E402

MV = {"menbeVideo": {"file": "klip-menbe.mp4"}}


def x(xid="a1", **o):
    d = {"id": xid, "title": "Sınaq", **MV}
    d.update(o)
    return d


def danisiq(dil, p=0.9, s=12.0, soz=30):
    return {"audio": True, "db": -20.0, "dil": dil, "dil_p": p, "nitq_s": s, "soz": soz}


class Qrup(unittest.TestCase):
    def test_azerbaijani_speech_keeps_the_original_voice_without_narrator(self):
        q = Q.qrup(x(), danisiq("az"), env={})
        self.assertEqual((q["grup"], q["qol"]), (1, "orijinal"))
        y = Q.tetbiq(x(), q)
        self.assertIs(y["ses"], False)
        self.assertTrue(y["orijinal_ses"] and y["yalniz_basliq"])

    def test_whisper_az_tr_mixup_on_a_local_site_counts_as_azerbaijani_but_confident_turkish_is_foreign(self):
        az_tr = {**danisiq("tr", p=0.6), "az_p": 0.3, "tr_p": 0.6}   # Whisper ehtimalı az ilə tr arasında bölür
        self.assertEqual(Q.qrup(x(tur="kanal"), az_tr, env={})["grup"], 1)
        self.assertEqual(Q.qrup(x(tur="kanal"), danisiq("tr", p=0.6), env={})["grup"], 3, "az/tr ehtimalı yoxdursa 0,6 — danışıq sayılmır")
        self.assertEqual(Q.qrup(x(tur="kanal"), danisiq("tr", p=0.95), env={})["grup"], 2)
        self.assertEqual(Q.qrup(x(tur="dunya"), az_tr, env={})["grup"], 2, "dünya saytının türkcə videosu xaricidir")

    def test_foreign_speech_and_no_speech_alternate_between_two_arms_by_story_id(self):
        arms2 = {Q.qrup(x(f"id{i}"), danisiq("ru"), env={})["qol"] for i in range(20)}
        self.assertEqual(arms2, {"oxunus", "altyazi"})
        sessiz = {"audio": True, "db": -22.0, "dil": "en", "dil_p": 0.4, "nitq_s": 0.8, "soz": 2}
        arms3 = {Q.qrup(x(f"id{i}"), sessiz, env={})["qol"] for i in range(20)}
        self.assertEqual(arms3, {"oxunus", "orijinal"})
        self.assertEqual(Q.qrup(x("sabit"), danisiq("ru"), env={})["qol"], Q.qrup(x("sabit"), danisiq("ru"), env={})["qol"], "eyni xəbər — eyni qol")
        self.assertEqual(Q.qrup(x(), {"audio": False}, env={})["grup"], 3)
        self.assertEqual(Q.qrup(x(), {"audio": True, "db": -60.0}, env={})["grup"], 3)

    def test_service_videos_and_no_footage_keep_the_narrator(self):
        self.assertEqual(Q.qrup(x(tur="hava"), danisiq("az"), env={})["qol"], "oxunus")
        self.assertEqual(Q.qrup(x(xidmet=True), danisiq("az"), env={})["qol"], "oxunus")
        self.assertEqual(Q.qrup({"id": "b", "title": "Kart"}, None, env={})["qol"], "oxunus")
        self.assertEqual(Q.qrup(x(), None, env={})["qol"], "oxunus", "ölçülmədisə əvvəlki kimi")
        y = Q.tetbiq(x(), Q.qrup(x(tur="hava"), None, env={}))
        self.assertNotIn("ses", y)
        self.assertNotIn("orijinal_ses", y)

    def test_music_with_a_hallucinated_low_confidence_language_is_no_speech(self):
        # 2026-11-29, 10 rus nümunəsi: musiqili rəqs videosu — Whisper «pt 0.52», 3 s, 6 söz uydurma mətn.
        self.assertEqual(Q.qrup(x(), {"audio": True, "db": -18.0, "dil": "pt", "dil_p": 0.52, "nitq_s": 3.0, "soz": 6}, env={})["grup"], 3)
        self.assertEqual(Q.qrup(x(), danisiq("ru", p=0.96), env={})["grup"], 2)

    def test_long_wordy_foreign_speech_with_low_language_confidence_is_foreign_not_silence(self):
        # İş 46350760548 (2026-11-30): Mareskanın ingiliscə mətbuat konfransı — 9,1 s klip, 7,8 s nitq, 25 söz, Whisper «en 0.37».
        # Əvvəl «danışıq yoxdur» sayılıb tərcüməsiz getmişdi.
        enso = {"audio": True, "db": -16.1, "dil": "en", "dil_p": 0.37, "nitq_s": 7.8, "soz": 25, "az_p": 0, "tr_p": 0, "dur": 9.1}
        q = Q.qrup(x(tur="x"), enso, env={})
        self.assertEqual(q["grup"], 2, q)
        self.assertIn("nitq güclü", q["sebeb"])
        # Klipin kiçik hissəsi danışıqdırsa (uzun klipdə 4 s fon danışığı) — əvvəlki kimi.
        self.assertEqual(Q.qrup(x(), {**enso, "nitq_s": 4.5, "dur": 30.0}, env={})["grup"], 3)
        # Musiqi süzgəci dəyişmir: 3 s, 6 söz uydurma mətn — danışıq yoxdur.
        self.assertEqual(Q.qrup(x(), {"audio": True, "db": -18.0, "dil": "pt", "dil_p": 0.52, "nitq_s": 3.0, "soz": 6, "dur": 10.0}, env={})["grup"], 3)
        # az/tr qarışığı yerli saytda əvvəlki qaydada (güclü nitq qaydası ona toxunmur).
        self.assertEqual(Q.qrup(x(tur="kanal"), {**enso, "dil": "tr", "dil_p": 0.6}, env={})["grup"], 3)
        # Dünya mənbəyinin türkcə danışığı xaricidir (iş 46355502721, A Haber: tr 0.47, 16,6 s, 22 söz, 45,7 s klip).
        ahaber = {"audio": True, "db": -16.7, "dil": "tr", "dil_p": 0.473, "nitq_s": 16.6, "soz": 22, "az_p": 0.002, "tr_p": 0.473, "dur": 45.7}
        self.assertEqual(Q.qrup(x(tur="dunya"), ahaber, env={})["grup"], 2)
        self.assertEqual(Q.qrup(x(tur="kanal"), ahaber, env={})["grup"], 3, "yerli saytda az/tr qarışığı ola bilər — əvvəlki kimi")

    def test_second_opinion_decides_when_base_is_unsure(self):
        # İş 46401015253 (2026-11-30, Qafqazinfo Telegram, Qaraheybət): base «fa 0.16» — fars hərfləri ilə uydurma mətn; turbo «az 0.57 + tr 0.19»,
        # mətn azərbaycanca («Biz indi gedirik… Mənlə fəqh eləsin hamısı»). Video xarici danışıq kimi orijinal səs + yazı ilə getmişdi.
        base = {"audio": True, "db": -16.7, "dil": "fa", "dil_p": 0.156, "nitq_s": 10.0, "soz": 18, "az_p": 0.039, "tr_p": 0.122, "dur": 23.9}
        self.assertTrue(Q.ikinci_lazim(base))
        self.assertEqual(Q.qrup(x(tur="kanal"), base, env={})["grup"], 2, "base tək qalsa — güclü nitq qaydası (əvvəlki kimi)")
        turbo = {"dil": "az", "dil_p": 0.571, "az_p": 0.571, "tr_p": 0.188, "nitq_s": 9.1, "soz": 19}
        q = Q.qrup(x(tur="kanal"), Q.birlesdir(base, turbo), env={})
        self.assertEqual((q["grup"], q["qol"]), (1, "orijinal"), q)
        self.assertIn("ikinci rəy large-v3-turbo (base: fa 0.16)", q["sebeb"])
        self.assertEqual(q["base"]["dil"], "fa")
        # İş 46396260368 (Bizim.Media, Kürdəmir): base səs-küyə «en 0.51, 40 söz» uydurdu («yeah, come on»), turbo 4 söz — danışıq yoxdur.
        kurd = {"audio": True, "db": -26.4, "dil": "en", "dil_p": 0.51, "nitq_s": 13.0, "soz": 40, "az_p": 0.001, "tr_p": 0.02, "dur": 14.0}
        self.assertEqual(Q.qrup(x(), Q.birlesdir(kurd, {"dil": "tr", "dil_p": 0.605, "az_p": 0, "tr_p": 0.605, "nitq_s": 2.5, "soz": 4}), env={})["grup"], 3)
        # Xarici danışıq ikinci rəydə də xaricidir — qapı yumşalmır (Enso: base en 0.37, turbo en 0.79).
        enso = {"audio": True, "db": -16.1, "dil": "en", "dil_p": 0.37, "nitq_s": 7.8, "soz": 25, "az_p": 0, "tr_p": 0, "dur": 9.1}
        self.assertEqual(Q.qrup(x(tur="x"), Q.birlesdir(enso, {"dil": "en", "dil_p": 0.789, "az_p": 0, "tr_p": 0, "nitq_s": 7.5, "soz": 24}), env={})["grup"], 2)
        # Azərbaycanca danışıq «danışıq yoxdur» sayılmırdı (iş 46297242736, Oxu.az: base tr 0.16 → turbo az 0.76).
        pk = {"audio": True, "db": -20.0, "dil": "tr", "dil_p": 0.163, "nitq_s": 11.9, "soz": 20, "az_p": 0.136, "tr_p": 0.163}
        self.assertEqual(Q.qrup(x(tur="kanal"), pk, env={})["grup"], 3)
        self.assertEqual(Q.qrup(x(tur="kanal"), Q.birlesdir(pk, {"dil": "az", "dil_p": 0.76, "az_p": 0.76, "tr_p": 0.107, "nitq_s": 11.0, "soz": 30}), env={})["grup"], 1)

    def test_second_opinion_is_asked_only_when_base_is_unsure_and_there_may_be_speech(self):
        self.assertFalse(Q.ikinci_lazim(danisiq("ru", p=0.96)), "əmin xarici danışıq")
        self.assertFalse(Q.ikinci_lazim(danisiq("az", p=0.9)), "əmin azərbaycanca")
        self.assertFalse(Q.ikinci_lazim({**danisiq("tr", p=0.6), "az_p": 0.3, "tr_p": 0.6}), "az+tr cəmi əmindir")
        self.assertFalse(Q.ikinci_lazim({"audio": True, "db": -20.0, "dil": "en", "dil_p": 0.4, "nitq_s": 0.8, "soz": 2}), "danışıq yoxdur")
        self.assertFalse(Q.ikinci_lazim({"audio": False}))
        self.assertFalse(Q.ikinci_lazim({"audio": True, "db": -60.0, "dil": "en", "dil_p": 0.3, "nitq_s": 9, "soz": 20}), "səs yoxdur")
        self.assertFalse(Q.ikinci_lazim(None))
        self.assertTrue(Q.ikinci_lazim({"audio": True, "db": -18.0, "dil": "pt", "dil_p": 0.52, "nitq_s": 3.0, "soz": 6}))
        self.assertEqual(Q.birlesdir(danisiq("ru"), None), danisiq("ru"), "ikinci rəy alınmadı — base ilə")
        self.assertEqual(Q.birlesdir(danisiq("ru"), {}), danisiq("ru"))

    def test_a_song_is_not_foreign_speech_the_pick_and_the_montage_agree(self):
        # İş 46636330200 (Mayami polisi, X): fon musiqisi «Bad boys» — turbo en 0.73, VAD 29,7 s «nitq», 14 söz; seçimin süzgəci
        # (video_yazi.temiz) bütün hissələri atdı (0 söz). Əvvəl qrup 2 idi və tərcümə tələb olunduğu üçün video hazırlanmadı.
        mayami = {**danisiq("en", p=0.73, s=29.7, soz=14), "e_nitq_s": 0.0, "e_soz": 0}
        q = Q.qrup(x(tur="x"), mayami, env={})
        self.assertEqual(q["grup"], 3, q["sebeb"])
        self.assertIn("musiqi/mahnı", q["sebeb"])
        self.assertIs(Q.tetbiq(x(tur="x"), q).get("yalniz_basliq"), None, "mahnı üçün tərcümə/yazı tələb olunmur")
        # Süzgəcin ölçüsü yoxdursa (köhnə ölçü) xam söz sıxlığı: 14 söz / 29,7 s = 0,5/s — danışıq deyil.
        xam = danisiq("en", p=0.9, s=29.7, soz=14)
        self.assertEqual(Q.qrup(x(tur="x"), xam, env={})["grup"], 3)
        self.assertIn("söz sıxlığı 0.5/s", Q.qrup(x(tur="x"), xam, env={})["sebeb"])
        # Real xarici danışıq (Mareska, mətbuat konfransı: 7,8 s, 25 söz) qrup 2 qalır.
        mareska = {**danisiq("en", p=0.95, s=7.8, soz=25), "e_nitq_s": 7.5, "e_soz": 24}
        self.assertEqual(Q.qrup(x(tur="x"), mareska, env={})["grup"], 2)
        # Azərbaycanca danışıq qərarı dəyişmir (base az danışıqda tez-tez aşağı ehtimal verir — süzgəc qrup 1-ə tətbiq olunmur).
        self.assertEqual(Q.qrup(x(), {**danisiq("az"), "e_nitq_s": 0.0, "e_soz": 0}, env={})["grup"], 1)
        # İkinci rəy etibarlı ölçünü də gətirir.
        b = Q.birlesdir(mayami, {"dil": "en", "dil_p": 0.73, "nitq_s": 29.7, "soz": 14, "e_nitq_s": 1.2, "e_soz": 3})
        self.assertEqual((b["e_nitq_s"], b["e_soz"]), (1.2, 3))

    def test_a_hand_picked_video_keeps_the_chosen_arm_over_the_experiment_parity(self):
        # Seçim əl ilə yolda xeber.json-a «qol» yazır (video-material); sahibin seçdiyi danışıqsız video oxunuşsuz gedir.
        sessiz = {"audio": True, "db": -20.0, "dil": "en", "dil_p": 0.4, "nitq_s": 0.0, "soz": 0}
        for xid in ("a1", "b2", "c3", "d4"):
            q = Q.qrup(x(xid, tur="x", qol="orijinal"), sessiz, env={})
            self.assertEqual((q["grup"], q["qol"]), (3, "orijinal"), xid)
            self.assertIn("əl ilə seçilmiş qol", q["sebeb"])
        xarici = {**danisiq("en", p=0.95, s=12.0, soz=30), "e_nitq_s": 11.0, "e_soz": 29}
        self.assertEqual(Q.qrup(x("a1", tur="x", qol="orijinal"), xarici, env={})["qol"], "altyazi", "qrup 2: orijinal səs + yazı (tərcümə qaydası qalır)")
        self.assertEqual(Q.qrup(x("a1", tur="x", qol="oxunus"), sessiz, env={})["qol"], "oxunus")
        self.assertEqual(Q.qrup(x("a1", tur="hava", qol="orijinal"), sessiz, env={})["qol"], "oxunus", "xidmət videosu dəyişmir")

    def test_switches(self):
        self.assertEqual(Q.qrup(x(), danisiq("az"), env={"VIDEO_SES_QRUP": "0"})["qol"], "oxunus")
        for i in range(10):
            self.assertEqual(Q.qrup(x(f"s{i}"), danisiq("ru"), env={"VIDEO_SINAQ": "0"})["qol"], "oxunus")
        self.assertEqual(Q.qrup(x(), danisiq("az"), env={"VIDEO_SINAQ": "0"})["qol"], "orijinal", "azərbaycanca danışıq sınaq deyil, qaydadır")


if __name__ == "__main__":
    unittest.main()


class OlcuPenceresi(unittest.TestCase):
    def test_klipi_ehate_edir(self):
        # tomek525 (2026-12-09): danışıq 38–45 s-də idi, ölçü ilk 30 s idi → «0.0 s nitq», altyazı yox. Pəncərə klip qədərdir.
        self.assertGreaterEqual(Q.OLCU_PENCERE_S, 59)
        with open(Q.__file__, encoding="utf-8") as fh:
            self.assertNotIn('"-t", "30"', fh.read())
