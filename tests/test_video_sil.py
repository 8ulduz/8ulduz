"""Yazının arxası hərəkətlə daşınan təmiz kadrlardan bərpa olunur.

Modellər burada yoxdur: yazını rənginə görə tapan və dəliyi sadə dolduran
əvəzedici işləyir. Yoxlanan kadrların izlənməsi və birləşdirilməsidir."""
import os
import pathlib
import sys
import unittest
from unittest import mock

try:
    import cv2 as cv
    import numpy as np
except ImportError:
    cv = None

QOVLUQ = pathlib.Path(__file__).resolve().parent.parent / ".github" / "scripts"
W, H, FPS = 360, 640, 30
QUTU = [.1, .42, .8, .12]


class Evez:
    """Modellərin əvəzi: tünd çəhrayı hərfləri tapır, dəliyi rənglə doldurur."""

    def __init__(self, sil):
        self.sil, self.say = sil, 0

    def lines(self, im):
        b, g, r = [im[:, :, i].astype(int) for i in range(3)]
        ys, xs = np.nonzero((r > 200) & (b > 200) & (g < 90))
        return [(xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)] if len(xs) > 20 else []

    def paint(self, im, hole):
        self.say += 1
        return np.clip(self.sil.soft(im, hole), 0, 255).astype(np.uint8)


@unittest.skipIf(cv is None, "OpenCV yoxdur")
class Berpa(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        sys.path.insert(0, str(QOVLUQ))
        import video_sil
        cls.m = video_sil
        rng = np.random.default_rng(5)
        cls.yer = [cv.GaussianBlur(cv.resize(rng.integers(40, 180, (70, 60, 3), dtype=np.uint8), (900, 1100),
                                             interpolation=cv.INTER_CUBIC), (0, 0), 3) for _ in range(2)]

    @staticmethod
    def yaz(im, metn="YER ADI"):
        for reng, en in (((30, 0, 30), 11), ((255, 0, 255), 5)):
            cv.putText(im, metn, (60, 310), cv.FONT_HERSHEY_SIMPLEX, 1.7, reng, en, cv.LINE_AA)
        return im

    def isle(self, temiz, yazili, **ayar):
        plan = self.m.Plan(W, H, len(temiz) / FPS)
        evez = Evez(self.m)
        giris = [self.yaz(k.copy()) if y else k.copy() for k, y in zip(temiz, yazili)]
        addim = FPS / plan.rate
        baxis = [cv.resize(giris[min(len(giris) - 1, round(i * addim))], (plan.lw, plan.lh), interpolation=cv.INTER_AREA)
                 for i in range(int(len(giris) / addim))]
        self.m.search("", plan, {"zolaqlar": [QUTU], "ortuk": [], "yazilar": [], **ayar}, evez, [], baxis)
        cixis = []
        self.son = self.m.Paint(W, H, FPS, plan, evez, 20, len(giris))
        say = self.son.run(iter(giris), cixis.append)
        self.assertEqual((say, len(cixis)), (len(giris), len(giris)))
        return giris, cixis, plan, evez

    def ferq(self, a, b, giris):
        yer = cv.dilate((np.abs(giris.astype(int) - b).max(axis=2) > 25).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
        return float(np.abs(a.astype(int) - b)[yer].mean()) if yer.any() else 0.

    def test_suruselen_kamerada_esl_arxa_fon_qayidir(self):
        temiz = [self.yer[0][20 + 5 * i:20 + 5 * i + H, 15 + 2 * i:15 + 2 * i + W].copy() for i in range(75)]
        giris, cixis, plan, _ = self.isle(temiz, [True] * 75)
        kecen = self.son
        m = self.m.Motion(plan.lw // 2, plan.lh // 2)
        for i in (10, 40):
            a, b = [m.look(giris[j], plan.at(j / FPS)) for j in (i - 1, i)]
            f = m.flow(b[2], a[2], b[1])
            bad, _ = m.wrong(b[0], m.moved(a[0], f), a[1] | b[1], f)
            print("DBG", i, m.w, m.h, "gözlənən", 2 / (W / m.w), 5 / (H / m.h), "dəlik", np.median(f[b[1] > 0], axis=0), "kənar", np.median(f[b[1] == 0], axis=0), "xəta", bad[b[1] == 0].mean(), np.percentile(bad[b[1] == 0], 90), "say", _.sum(), "boya", kecen.painted, kecen.carried, kecen.shots, "maska", (plan.at(1) > 0).mean())
        # Yazının arxası əvvəl onun yanında görünürdü. O görüntü geri qayıdır.
        son = [self.ferq(c, t, g) for c, t, g in list(zip(cixis, temiz, giris))[45:]]
        self.assertLess(np.median(son), 7, son)
        self.assertLess(max(son), 16)
        kenar = cv.dilate(plan.at(1), np.ones((25, 25), np.uint8))
        kenar = cv.resize(kenar, (W, H)) == 0
        for c, g in zip(cixis, giris):
            self.assertEqual(int(np.abs(c.astype(int) - g)[kenar].max()), 0)

    def test_sonra_cixan_yazinin_altinda_evvelki_goruntu_qalir(self):
        temiz = [self.yer[0][:H, :W].copy() for _ in range(70)]
        giris, cixis, _, evez = self.isle(temiz, [i >= 30 for i in range(70)])
        self.assertEqual(evez.say, 0)
        self.assertLess(max(self.ferq(c, t, g) for c, t, g in zip(cixis, temiz, giris)), 2)

    def test_yeni_planda_kohne_fon_qalmir(self):
        temiz = [self.yer[i // 40][100:100 + H, 50:50 + W].copy() for i in range(80)]
        giris, cixis, _, evez = self.isle(temiz, [True] * 80)
        self.assertGreaterEqual(evez.say, 2)
        kohne = np.abs(self.yer[0].astype(int) - self.yer[1])[100:100 + H, 50:50 + W].mean()
        for i in (39, 40, 41, 60):
            self.assertLess(self.ferq(cixis[i], temiz[i], giris[i]), .8 * kohne)
            # Hərflərin rəngi heç yerdə qalmır.
            b, g, r = [cixis[i][:, :, k].astype(int) for k in range(3)]
            self.assertEqual(int(((r > 205) & (b > 205) & (g < 90)).sum()), 0)

    def test_eyni_plana_qayidanda_yeniden_cekilmir(self):
        temiz = [self.yer[(i // 25) % 2][100:100 + H, 50:50 + W].copy() for i in range(125)]
        _, _, _, evez = self.isle(temiz, [True] * 125)
        self.assertLessEqual(evez.say, 3)

    def test_qorunan_yer_deyismir(self):
        temiz = [self.yer[0][:H, :W].copy() for _ in range(20)]
        giris, cixis, *_ = self.isle(temiz, [True] * 20, yazilar=[[.1, .3, .4, .3]])
        l, t, r, b = int(.12 * W), int(.32 * H), int(.48 * W), int(.58 * H)
        self.assertEqual(int(np.abs(cixis[10].astype(int) - giris[10])[t:b, l:r].max()), 0)

    def test_deyisen_yazi_altyazi_kimi_taninir(self):
        plan = self.m.Plan(W, H, 8, 32)
        kadr = [cv.resize(self.yaz(self.yer[0][:H, :W].copy(), s), (plan.lw, plan.lh), interpolation=cv.INTER_AREA)
                for s in ("BU GUN", "HAMI", "GELDI SIZ", "NECE") for _ in range(8)]
        q = self.m.captions("", plan, {"zolaqlar": [QUTU]}, Evez(self.m), kadr)[0]
        self.assertEqual(q["metn"], 4)
        q = self.m.captions("", plan, {"zolaqlar": [QUTU]}, Evez(self.m), kadr[:8] * 4)[0]
        self.assertEqual(q["metn"], 1)

    def test_model_yoxdursa_bulaniq_ortuk_qoyulmur(self):
        import importlib.util
        spec = importlib.util.spec_from_file_location("video_berpa", QOVLUQ / "video-berpa.py")
        berpa = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(berpa)
        with mock.patch.dict(os.environ, {"VIDEO_SIL_QOVLUQ": "/yoxdur"}):
            self.assertRaises(ValueError, berpa.models)
        with mock.patch.dict(os.environ, {"VIDEO_SIL_QOVLUQ": ""}):
            self.assertIsNone(berpa.models())


if __name__ == "__main__":
    unittest.main()
