"""Videodakı danışığın yazısı (.github/scripts/video_yazi.py; koordinator, 2026-11-29). Whisper və ffmpeg burada işləmir: uydurma yazıdan
qoruyan süzgəc (temiz) təmiz funksiyadır."""
import os
import sys
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".github", "scripts"))
import video_yazi as Y  # noqa: E402


def h(m, b=0.0, s=2.0, sessiz=0.05, logp=-0.3, sixilma=1.4):
    return {"b": b, "s": s, "m": m, "sessiz": sessiz, "logp": logp, "sixilma": sixilma}


class Dil(unittest.TestCase):
    def test_az_tr_ne_transkript_ne_de_soz_vaxti_yaradir(self):
        for dil in ("az", "tr", "tr-TR", "az-Latn-AZ"):
            model = Mock()
            model.detect_language.return_value = (dil, .95, [])
            model.transcribe.side_effect = AssertionError("yerli danışıq yazıldı")
            with patch.object(Y, "nitq_aralari", return_value=[{"start": 0, "end": 160000}]):
                y, xam, soz = Y.nitqi_yaz(range(160000), model, word_timestamps=True)
            self.assertEqual((y["dil"], y["nitq_s"], y["soz"], y["metn"], y["hisseler"], xam, soz),
                             (dil, 10, 0, "", [], [], []))
            self.assertEqual(Y.dinle("olmayan.mp4", 0, 1, dil, model)["soz"], [])
            model.transcribe.assert_not_called()

    def test_yerli_nitqden_evvel_qisa_kuy_xarici_danisiq_sayilmir(self):
        model = Mock()
        model.detect_language.side_effect = [("ko", .36, []), ("az", .96, [])]
        with patch.object(Y, "nitq_aralari", return_value=[{"start":0,"end":15520}, {"start":32000,"end":224000}]):
            y, _, _ = Y.nitqi_yaz(range(224000), model)
        self.assertEqual(y["dil"], "az")
        model.transcribe.assert_not_called()

    def test_dil_qarisiqdirsa_yalniz_xarici_hisse_oz_vaxtinda(self):
        model = Mock()
        model.detect_language.side_effect = [("az", .95, []), ("en", .9, []), ("tr", .8, [])]
        model.transcribe.return_value = ([SimpleNamespace(start=.5, end=2, text="Hello", no_speech_prob=.1,
                                                         avg_logprob=-.4, compression_ratio=1.1)], None)
        with patch.object(Y, "nitq_aralari", return_value=[{"start": i, "end": i + 48000} for i in range(0,144000,48000)]):
            y, _, _ = Y.nitqi_yaz(range(144000), model)
        self.assertEqual(model.transcribe.call_count, 1)
        self.assertEqual(model.transcribe.call_args.args[0], range(48000,96000))
        self.assertEqual(y["hisseler"], [{"b": 3.5, "s": 5, "m": "Hello"}])

    def test_ikinci_rey_nitqi_bir_pencerede_olcur(self):
        import numpy as np
        ses = np.arange(100*16000, dtype=np.float32)
        aralar = [{"start": i*16000, "end": (i+4)*16000} for i in range(0, 40, 5)]
        for cavab, dil in [(("az", .97, [("az", .97), ("tr", .02)]), "az"), (("ru", .93, [("ru", .93)]), "ru")]:
            model = Mock()
            model.detect_language.return_value = cavab
            with patch.object(Y, "nitq_aralari", return_value=aralar):
                y, _, _ = Y.nitqi_yaz(ses, model, yalniz_dil=True, pencere=True)
            olculen = [c.kwargs["audio"] for c in model.detect_language.call_args_list]
            self.assertEqual([len(a) // 16000 for a in olculen], [28, 4])
            self.assertEqual(olculen[0][4*16000], 5*16000, "sükut pəncərəyə düşmür")
            self.assertEqual((y["dil"], y["nitq_s"], y["yalniz_dil"]), (dil, 32, True))
            model.transcribe.assert_not_called()
        # Uzun nitqdə hər yarıdan bir pəncərə, cəmi iki ölçü.
        uzun = [{"start": i*16000, "end": (i+15)*16000} for i in range(0, 90, 15)]
        self.assertEqual([len(q) // 16000 for q in Y.pencereler(ses, uzun)], [30, 30])
        self.assertEqual(Y.pencereler(ses, []), [])

    def test_son_xarici_hisse_bos_olanda_ayrica_bildirilir(self):
        model = Mock()
        model.detect_language.side_effect = [("en", .96, []), ("tr", .97, []), ("en", .95, [])]
        model.transcribe.side_effect = [([SimpleNamespace(start=0, end=2, text="Hello", no_speech_prob=.1,
                                                         avg_logprob=-.4, compression_ratio=1.1)], None), ([], None)]
        with patch.object(Y, "nitq_aralari", return_value=[{"start": i, "end": i + 48000} for i in range(0,144000,48000)]):
            y, _, _ = Y.nitqi_yaz(range(144000), model)
        self.assertEqual(y["bos_xarici"], 1)
        self.assertEqual(model.transcribe.call_count, 2)

    def test_kino_sessizlik_ve_bolunmus_dil_ehtimali(self):
        for cavab, yalniz, ara in [(("en", .94, []), True, True), (("fa", .3, [("az",.22),("tr",.18)]), False, True),
                                    (None, False, False)]:
            model = Mock()
            model.detect_language.return_value = cavab
            with patch.object(Y, "nitq_aralari", return_value=[{"start": 0, "end": 64000}] if ara else []):
                y, _, _ = Y.nitqi_yaz(range(64000), model, yalniz_dil=yalniz)
            self.assertTrue(y["yalniz_dil"])
            model.transcribe.assert_not_called()


    def test_qonsu_cavablar_ilkin_vaxtinda_qalir(self):
        model = Mock()
        def soz(start, end, word):
            return SimpleNamespace(start=start, end=end, word=word)
        model.transcribe.return_value = ([SimpleNamespace(text="Yes. Thanks.", no_speech_prob=.02,
            avg_logprob=-.25, compression_ratio=1.1, words=[soz(.1,.9,"Yes."), soz(1.2,1.9," Thanks.")])], None)
        xarici = [(0,16000,"en"), (64000,80000,"en"), (85000,101000,"de")]
        with patch.dict(sys.modules, {"numpy": SimpleNamespace(concatenate=lambda xs: sum(xs, []))}):
            rows = Y.birlikde_yaz(list(range(101000)), model, xarici, 5)
        self.assertEqual(model.transcribe.call_count, 1)
        self.assertEqual(model.transcribe.call_args.args[0], list(range(16000))+list(range(64000,80000)))
        self.assertEqual(Y.temiz(rows[0]+rows[64000]), [{"b":.1,"s":.9,"m":"Yes."},{"b":4.2,"s":4.9,"m":"Thanks."}])

    def test_kontekstde_iten_son_replika_ayrica_dinlenir(self):
        model = Mock()
        def segment(m):
            return SimpleNamespace(start=0,end=1,text=m,no_speech_prob=.02,avg_logprob=-.25,compression_ratio=1.1,
                                   words=[SimpleNamespace(start=0,end=1,word=m)])
        model.transcribe.side_effect = [([segment("Hello!")], None), ([segment("Bye!")], None)]
        aralar = [(0,16000,"en"), (48000,64000,"en")]
        with patch.dict(sys.modules, {"numpy": SimpleNamespace(concatenate=lambda xs: sum(xs, []))}), \
                patch.dict(os.environ, {"YAZI_DEQIQ_QOVLUQ":"/model"}), \
                patch.object(Y,"dil_olc",return_value=({"dil":"en"},aralar)), patch.object(Y,"deqiq_model",return_value=model):
            y, _, _ = Y.nitqi_yaz(list(range(64000)), model)
        self.assertEqual(model.transcribe.call_count, 2)
        self.assertEqual(model.transcribe.call_args.args[0], list(range(48000,64000)))
        self.assertEqual(y["bos_xarici"], 0)
        self.assertEqual(y["hisseler"][-1], {"b":3,"s":4,"m":"Bye!"})

    def test_deqiq_model_yalniz_xarici_nitq_ucun(self):
        ilk, ikinci = Mock(), Mock()
        ilk.detect_language.side_effect = [("tr", .97, []), ("ru", .91, [])]
        ikinci.transcribe.return_value = ([SimpleNamespace(start=.1, end=.35, text="Спасибо!", no_speech_prob=.05,
                                                           avg_logprob=-.3, compression_ratio=1.1)], None)
        with patch.dict(os.environ, {"YAZI_DEQIQ_QOVLUQ": "/model"}), patch.object(
                Y, "nitq_aralari", return_value=[{"start": 0, "end": 16000}]), patch.object(
                Y, "deqiq_model", return_value=ikinci) as sec:
            Y.nitqi_yaz(range(16000), ilk)
            sec.assert_not_called()
            y, _, _ = Y.nitqi_yaz(range(16000), ilk)
        ilk.transcribe.assert_not_called()
        self.assertEqual(y["metn"], "Спасибо!")
        self.assertEqual(y["hisseler"], [{"b":0,"s":1,"m":"Спасибо!"}])
        self.assertTrue(ikinci.transcribe.call_args.kwargs["word_timestamps"])
        self.assertTrue(y["deqiq"])

    def test_bir_soz_uzun_danisiqi_tesdiqlemir(self):
        for rows in [[h("Hi", 0, 1)], [h("Hi", 3, 6)], [h("A", 0, 2), h("B", 4, 6)], []]:
            self.assertTrue(Y.natamam(0, 6, rows))
        self.assertTrue(Y.natamam(0, .6, []))
        self.assertFalse(Y.natamam(0, 6, [h("Yes", .2, 2), h("Yes", 3, 5.9)]))

    def test_fasileden_sonra_eyni_cavab_ve_qisa_soz_itmir(self):
        model = Mock()
        model.detect_language.side_effect = [("en", .94, []), ("en", .52, []), ("az", .99, [])]
        model.transcribe.return_value = ([SimpleNamespace(start=0, end=.7, text="Yes", no_speech_prob=.1,
                                                         avg_logprob=-.4, compression_ratio=1.1)], None)
        with patch.object(Y, "nitq_aralari", return_value=[{"start": i, "end": i + 11200} for i in (0, 32000, 64000)]):
            y, _, _ = Y.nitqi_yaz(range(80000), model)
        self.assertEqual(y["metn"], "Yes Yes")
        self.assertEqual(y["xarici_aralar"], [[0, .7], [2, 2.7]])
        self.assertEqual(y["bos_xarici"], 0)
        self.assertEqual(model.transcribe.call_count, 2)


class Temiz(unittest.TestCase):
    def test_reliable_segments_are_kept_in_order_with_rounded_times(self):
        out = Y.temiz([h(" Ребята, вот такой смартфон. ", 0.04, 2.36), h("Выпустила компания Huawei.", 2.36, 5.0)])
        self.assertEqual(out, [{"b": 0.0, "s": 2.4, "m": "Ребята, вот такой смартфон."}, {"b": 2.4, "s": 5.0, "m": "Выпустила компания Huawei."}])

    def test_hallucination_guards_drop_silence_low_confidence_and_repetition(self):
        # Whisper musiqidə və səs-küydə cümlə uydurur: nitq olmama ehtimalı, aşağı əminlik, təkrarlanan söz (sıxılma nisbəti).
        self.assertEqual(Y.temiz([h("Субтитры сделал DimaTorzok", sessiz=0.8)]), [])
        self.assertEqual(Y.temiz([h("Продолжение следует", logp=-1.4)]), [])
        self.assertEqual(Y.temiz([h("да да да да да да да да да да", sixilma=3.1)]), [])
        self.assertEqual(Y.temiz([h("   ")]), [])

    def test_the_same_sentence_twice_in_a_row_counts_once(self):
        out = Y.temiz([h("Спасибо за просмотр."), h("Спасибо за просмотр."), h("До встречи.")])
        self.assertEqual([x["m"] for x in out], ["Спасибо за просмотр.", "До встречи."])

    def test_segment_end_is_clamped_to_the_decoded_audio(self):
        # ABC klipi (2026-12-06): Whisper son hissəni 127,3 s-ə qədər yazdı, fayl 126,5 s — bütöv klipdə montaj qapısı düşürdü.
        out = Y.temiz([h("First.", 0.0, 120.0), h("Last words.", 124.2, 127.34), h("Ghost.", 126.9, 128.0)], uzun=126.52)
        self.assertEqual(out, [{"b": 0.0, "s": 120.0, "m": "First."}, {"b": 124.2, "s": 126.5, "m": "Last words."}])
        self.assertEqual(Y.temiz([h("x", 1.0, 3.0)]), [{"b": 1.0, "s": 3.0, "m": "x"}])

    def test_missing_fields_do_not_break(self):
        self.assertEqual(Y.temiz([{"m": "Salam"}]), [{"b": 0.0, "s": 0.0, "m": "Salam"}])


class Replikalar(unittest.TestCase):
    def test_qisa_fasile_dil_deyismesi_ve_yerli_serhed(self):
        qisa = [{"start": round(b*16000), "end": round(s*16000)}
                for b, s in [(0, 3), (8, 8.7), (9, 12), (12.5, 15), (15.3, 18), (20, 21)]]
        with patch.object(Y, "nitq_aralari", return_value=qisa):
            self.assertEqual(Y.replika_aralari([], [[8,18]]),
                             [[8,8.7], [9,12], [12.5,15], [15.3,18]])


if __name__ == "__main__":
    unittest.main()
