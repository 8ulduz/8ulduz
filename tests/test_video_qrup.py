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

    def test_switches(self):
        self.assertEqual(Q.qrup(x(), danisiq("az"), env={"VIDEO_SES_QRUP": "0"})["qol"], "oxunus")
        for i in range(10):
            self.assertEqual(Q.qrup(x(f"s{i}"), danisiq("ru"), env={"VIDEO_SINAQ": "0"})["qol"], "oxunus")
        self.assertEqual(Q.qrup(x(), danisiq("az"), env={"VIDEO_SINAQ": "0"})["qol"], "orijinal", "azərbaycanca danışıq sınaq deyil, qaydadır")


if __name__ == "__main__":
    unittest.main()
