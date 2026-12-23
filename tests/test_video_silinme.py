"""Mənbənin əlavə yazısı kadrdan silinir, üstünə rəngli lövhə qoyulmur."""
import importlib.util
import pathlib
import unittest

try:
    import cv2 as cv
    import numpy as np
except ImportError:
    cv = None

YOL = pathlib.Path(__file__).resolve().parent.parent / ".github" / "scripts" / "video-berpa.py"
W, H = 540, 960


@unittest.skipIf(cv is None, "OpenCV yoxdur")
class Silinme(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec = importlib.util.spec_from_file_location("video_berpa", YOL)
        cls.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.m)
        rng = np.random.default_rng(7)
        # Hərəkətli kamera: böyük mənzərə kadrdan kadra sürüşür.
        genis = rng.integers(60, 190, (60, 60, 3), dtype=np.uint8)
        cls.menzere = cv.GaussianBlur(cv.resize(genis, (900, 1300), interpolation=cv.INTER_CUBIC), (0, 0), 5)

    def temiz(self, i):
        return self.menzere[20 + 9 * i:20 + 9 * i + H, 15 + 11 * i:15 + 11 * i + W].copy()

    def yazi(self, im, y=300):
        for reng, en in (((0, 0, 0), 9), ((255, 255, 255), 4)):
            cv.putText(im, "Bu gun iki yer", (60, y), cv.FONT_HERSHEY_SIMPLEX, 1.6, reng, en, cv.LINE_AA)
        return im

    def test_fonsuz_herfler_silinir_etraf_deyismir(self):
        kadrlar = [self.yazi(self.temiz(i)) for i in range(12)]
        e = self.m.Erase(W, H, [[.09, .26, .8, .08]], kadrlar)
        self.assertEqual([j[0] for j in e.jobs], ["text"])
        for i in (0, 5, 11):
            son, esl = e.apply(kadrlar[i]), self.temiz(i)
            ferq = np.abs(son.astype(int) - esl).max(axis=2)
            evvel = np.abs(kadrlar[i].astype(int) - esl).max(axis=2)
            herf = evvel > 40
            self.assertGreater(evvel[herf].mean(), 80)
            self.assertLess(ferq[herf].mean(), evvel[herf].mean() * .3)
            self.assertEqual(int(np.abs(son.astype(int) - kadrlar[i])[380:].max()), 0)

    def test_fonlu_lovhe_etraf_goruntu_ile_evez_olunur(self):
        def lovheli(i):
            im = self.temiz(i)
            if i > 2:
                cv.rectangle(im, (0, 600), (W, 720), (230, 90, 10), -1)
                self.yazi(im, 670)
            return im
        kadrlar = [lovheli(i) for i in range(12)]
        e = self.m.Erase(W, H, [[0, .63, 1, .115]], kadrlar)
        self.assertEqual([j[0] for j in e.jobs], ["panel"])
        son = e.apply(kadrlar[8]).astype(int)
        mavi = (son[:, :, 0] - son[:, :, 2]) > 110
        self.assertLess(int(mavi.sum()), 60)
        # Doldurulan yer mənzərənin öz işıqlığındadır, tünd lövhə deyil.
        self.assertLess(abs(son[610:710].mean() - self.temiz(8)[610:710].mean()), 25)

    def test_ferqli_rengli_lovhe_bos_zolaq_qoymur(self):
        def lovheli(i):
            im = self.temiz(i)
            cv.rectangle(im, (0, 600), (400, 720), (160, 120, 20), -1)
            cv.rectangle(im, (400, 600), (W, 720), (245, 245, 245), -1)
            cv.circle(im, (470, 660), 34, (170, 90, 10), -1)
            return self.yazi(im, 670)
        kadrlar = [lovheli(i) for i in range(12)]
        e = self.m.Erase(W, H, [[0, .63, 1, .11]], kadrlar)
        self.assertEqual([j[0] for j in e.jobs], ["panel"])
        son = e.apply(kadrlar[8])
        self.assertLess(int((son[600:720].min(axis=2) > 225).sum()), 60)

    def test_yazisi_deyisen_zolaq_butov_silinir(self):
        def zolaqli(i):
            im = self.temiz(i)
            cv.rectangle(im, (60, 850), (W, H), (30, 30, 215), -1)
            cv.putText(im, ["DEMIR YUMRUQ", "NE VAXT", "BILIREM", "NECE ETMEK"][i % 4], (80 + 30 * (i % 4), 925),
                       cv.FONT_HERSHEY_SIMPLEX, 1.7, (255, 255, 255), 5, cv.LINE_AA)
            return im
        kadrlar = [zolaqli(i) for i in range(12)]
        e = self.m.Erase(W, H, [[.09, .885, .91, .115]], kadrlar)
        self.assertEqual([j[0] for j in e.jobs], ["panel"])
        for i in (2, 7):
            son = e.apply(kadrlar[i]).astype(int)
            self.assertLess(int((son[850:].min(axis=2) > 215).sum()), 40)
            self.assertLess(int(((son[850:, :, 2] - son[850:, :, 1]) > 120).sum()), 60)

    def test_fonsuz_deyisen_yazi_qalmir(self):
        def yazili(i):
            im = self.temiz(i)
            cv.putText(im, ["BIR IKI UC", "DORD BES", "ALTI YEDDI", "SEKKIZ ON"][i % 4], (50 + 25 * (i % 4), 640),
                       cv.FONT_HERSHEY_SIMPLEX, 2, (255, 255, 255), 7, cv.LINE_AA)
            return im
        kadrlar = [yazili(i) for i in range(12)]
        e = self.m.Erase(W, H, [[.08, .61, .85, .065]], kadrlar)
        for i in (2, 7):
            son = e.apply(kadrlar[i])
            self.assertLess(int((son[580:660].min(axis=2) > 235).sum()), 60)

    def test_emoji_de_silinir(self):
        def emojili(i):
            im = self.yazi(self.temiz(i))
            cv.circle(im, (470, 288), 27, (40, 30, 225), -1)
            return im
        kadrlar = [emojili(i) for i in range(12)]
        e = self.m.Erase(W, H, [[.09, .255, .85, .09]], kadrlar)
        self.assertEqual([j[0] for j in e.jobs], ["text"])
        son = e.apply(kadrlar[4]).astype(int)
        qirmizi = (son[:, :, 2] - son[:, :, 1]) > 130
        self.assertLess(int(qirmizi.sum()), 60)

    def test_herfin_qara_altligi_da_silinir(self):
        def altliqli(i):
            im = np.clip(self.temiz(i).astype(int) + 60, 0, 255).astype(np.uint8)
            cv.rectangle(im, (56, 262), (450, 314), (8, 8, 8), -1)
            cv.putText(im, "Bu gun iki yer", (60, 300), cv.FONT_HERSHEY_SIMPLEX, 1.6, (255, 255, 255), 4, cv.LINE_AA)
            return im
        kadrlar = [altliqli(i) for i in range(12)]
        e = self.m.Erase(W, H, [[.09, .262, .76, .076]], kadrlar)
        son = e.apply(kadrlar[4])
        self.assertLess(int((son[262:314, 56:450].max(axis=2) < 40).sum()), 400)

    def test_herf_tapilmasa_kadr_bulanmir(self):
        kadrlar = [np.full((H, W, 3), 90, np.uint8) for _ in range(6)]
        e = self.m.Erase(W, H, [[.1, .3, .8, .1]], kadrlar, force=2)
        self.assertEqual(e.jobs, [])

    def test_qorunan_yaziya_toxunulmur(self):
        kadrlar = [self.yazi(self.temiz(i)) for i in range(12)]
        qoru = np.zeros((H, W), np.uint8)
        qoru[250:320] = 255
        e = self.m.Erase(W, H, [[.09, .26, .8, .08]], kadrlar, qoru)
        ferq = np.abs(e.apply(kadrlar[3]).astype(int) - kadrlar[3])
        self.assertLess(int(ferq[256:314].max()), 3)


if __name__ == "__main__":
    unittest.main()
