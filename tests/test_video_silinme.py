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

    def deyisen(self, i, x=30):
        # Hər sətir ölçülən qutudan enlidir və kənarı qaradır.
        im = self.temiz(i)
        soz = ["OTURMAQ MENIM", "UCUN DAHA RAHAT", "OLUR DEDI", "SONRA GETDI"][i % 4]
        for reng, en in (((0, 0, 0), 9), ((255, 255, 255), 4)):
            cv.putText(im, soz, (x, 640), cv.FONT_HERSHEY_SIMPLEX, 1.6, reng, en, cv.LINE_AA)
        return im

    def test_qutudan_enli_deyisen_yazi_bulanmadan_silinir(self):
        kadrlar = [self.deyisen(i) for i in range(12)]
        e = self.m.Erase(W, H, [[.3, .615, .35, .065]], kadrlar)
        # Bütün video boyu qalan bulanıq düzbucaqlı silinmə deyil.
        self.assertEqual([j[0] for j in e.jobs], ["live"])
        for k in kadrlar:
            e.watch(k)
        for i, kadr in enumerate(kadrlar):
            yaxin = [(j, kadrlar[j]) for d in (1, 2, 3) for j in (i + d, i - d) if 0 <= j < 12]
            son, esl = e.apply(kadr, yaxin).astype(int), self.temiz(i).astype(int)
            self.assertLess(int((son[580:665].min(axis=2) > 235).sum()), 60)
            self.assertLess(int((son[580:665].max(axis=2) < 25).sum()), 60)
            self.assertLess(np.abs(son - esl)[580:665].mean(), 6)

    def test_yazinin_arxasi_qonsu_kadrlardan_qayidir(self):
        rng = np.random.default_rng(3)
        menzere = cv.GaussianBlur(cv.resize(rng.integers(70, 190, (130, 90, 3), dtype=np.uint8), (900, 1300), interpolation=cv.INTER_CUBIC), (0, 0), 1.2)
        temiz = [menzere[20 + 9 * i:20 + 9 * i + H, 15 + 11 * i:15 + 11 * i + W].copy() for i in range(12)]
        kadrlar = [self.yazi(t.copy()) for t in temiz]
        qutu = [[.09, .26, .8, .08]]
        yalniz = self.m.Erase(W, H, qutu, kadrlar)
        e = self.m.Erase(W, H, qutu, kadrlar)
        e.now = yalniz.now = 5
        self.assertEqual([j[0] for j in e.jobs], ["text"])
        (L, T, R, B), maska = e.jobs[0][1], e.jobs[0][2]
        def ferq(im):
            return np.abs(im.astype(int) - temiz[5])[T:B, L:R][maska > 0].mean()
        hamar = ferq(yalniz.apply(kadrlar[5]))
        esl = ferq(e.apply(kadrlar[5], [(j, kadrlar[j]) for j in (8, 2, 10, 0)]))
        self.assertLess(esl, hamar * .5)

    def test_duran_basliq_deyisen_yazi_sayilmir(self):
        # Parlaq mənzərə hərfləri bəzi kadrlarda dəyişik göstərir.
        def parlaq(i):
            im = np.clip(self.temiz(i).astype(int) + 70, 0, 255).astype(np.uint8)
            cv.circle(im, (80 + 35 * i, 290), 45, (255, 255, 255), -1)
            return self.yazi(im)
        e = self.m.Erase(W, H, [[.09, .26, .8, .08]], [parlaq(i) for i in range(12)])
        self.assertEqual([j[0] for j in e.jobs], ["text"])

    def test_nisanin_qutudan_kenar_ikinci_setri_de_silinir(self):
        def nisanli(i):
            im = np.clip(self.temiz(i).astype(int) - 40, 0, 255).astype(np.uint8)
            cv.putText(im, "darkweb", (180, 500), cv.FONT_HERSHEY_SIMPLEX, 1.2, (255, 255, 255), 4, cv.LINE_AA)
            cv.putText(im, "haber", (260, 535), cv.FONT_HERSHEY_SIMPLEX, .8, (255, 255, 255), 2, cv.LINE_AA)
            return im
        kadrlar = [nisanli(i) for i in range(12)]
        e = self.m.Erase(W, H, [], kadrlar)
        x, y, w, h = e.whole([.32, .485, .32, .045], kadrlar)
        self.assertGreater((y + h) * H, 532)
        self.assertLess((y + h) * H, 565)

    def test_doldurulan_yerde_yamaq_gorunmur(self):
        rng = np.random.default_rng(5)
        # Fotoya oxşar mənzərə: müxtəlif ölçülü yumşaq rəng sahələri.
        menzere = np.zeros((1300, 900, 3), np.float32)
        for bol, guc in ((8, 20), (24, 40), (70, 60)):
            ses = cv.resize(rng.normal(size=(1300 // bol + 1, 900 // bol + 1, 3)).astype(np.float32), (900, 1300), interpolation=cv.INTER_CUBIC)
            menzere += guc * ses
        menzere = np.clip(menzere + 120, 0, 215).astype(np.uint8)
        temiz = [menzere[20 + 9 * i:20 + 9 * i + H, 15 + 11 * i:15 + 11 * i + W].copy() for i in range(12)]
        kadrlar = [self.yazi(t.copy()) for t in temiz]
        e = self.m.Erase(W, H, [[.09, .26, .8, .08]], kadrlar)
        self.assertEqual([j[0] for j in e.jobs], ["text"])
        (L, T, R, B), maska = e.jobs[0][1], e.jobs[0][2]
        kohne = kadrlar[4].copy()
        kohne[T:B, L:R] = cv.inpaint(kohne[T:B, L:R], maska, 3, cv.INPAINT_TELEA)
        yer = np.zeros((H, W), bool)
        yer[T:B, L:R] = maska > 0
        def kenar(im):
            g = cv.cvtColor(im, cv.COLOR_BGR2GRAY).astype(np.float32)
            return np.stack([cv.Sobel(g, cv.CV_32F, 1, 0), cv.Sobel(g, cv.CV_32F, 0, 1)])
        def ferq(im):
            return (np.abs(im.astype(int) - temiz[4]).mean(axis=2)[yer].mean(),
                    np.abs(kenar(im) - kenar(temiz[4])).sum(axis=0)[yer].mean())
        yeni, evvel = ferq(e.apply(kadrlar[4])), ferq(kohne)
        self.assertLess(yeni[0], evvel[0])
        self.assertLess(yeni[1], evvel[1])

    def test_solgun_loqonun_yarisi_qalmir(self):
        def nisanli(i):
            im = np.clip(self.temiz(i).astype(int) - 60, 0, 255).astype(np.uint8)
            for soz, x, guc in (("SUM", 150, 110), ("QAY", 245, 30), ("IT24", 335, 110)):
                qat = np.zeros((H, W), np.uint8)
                cv.putText(qat, soz, (x, 500), cv.FONT_HERSHEY_SIMPLEX, 1.3, 255, 4, cv.LINE_AA)
                im = np.clip(im + (qat[:, :, None] / 255 * guc), 0, 255).astype(np.uint8)
            return im
        kadrlar = [nisanli(i) for i in range(12)]
        e = self.m.Erase(W, H, [], kadrlar)
        # Hərflərin bir hissəsi tapılırsa, bütün nişan qonşu kadrlara verilir.
        if e.add([.26, .48, .57, .05], kadrlar, None, 0, "text"):
            qat = np.zeros((H, W), np.uint8)
            cv.putText(qat, "QAY", (245, 500), cv.FONT_HERSHEY_SIMPLEX, 1.3, 255, 4, cv.LINE_AA)
            yan = (cv.dilate(qat, np.ones((9, 9), np.uint8)) > 0) & (qat == 0)
            esl = np.clip(self.temiz(4).astype(int) - 60, 0, 255)
            def iz(im):
                d = (im.astype(int) - esl).mean(axis=2)
                return d[qat > 200].mean() - d[yan].mean()
            self.assertGreater(iz(kadrlar[4]), 18)
            self.assertLess(abs(iz(e.apply(kadrlar[4]))), 6)

    def test_cerciveden_cixan_emoji_yarimciq_qalmir(self):
        def emojili(i):
            im = self.yazi(self.temiz(i))
            cv.circle(im, (478, 288), 27, (40, 30, 225), -1)
            return im
        kadrlar = [emojili(i) for i in range(12)]
        e = self.m.Erase(W, H, [[.09, .255, .79, .09]], kadrlar)
        son = e.apply(kadrlar[4]).astype(int)
        self.assertLess(int(((son[:, :, 2] - son[:, :, 1]) > 130).sum()), 60)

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
