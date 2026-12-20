import sys
from pathlib import Path
import unittest
from unittest.mock import patch
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / ".github/scripts/v2"))
import sesli_tercume as S


def dalga(hz, duration=1):
    return (.2*np.sin(np.arange(round(duration*S.SR))*2*np.pi*hz/S.SR)).astype("f")


class SesliTercume(unittest.TestCase):
    def test_replikalar(self):
        x = np.concatenate((dalga(126, 3), dalga(214, 2)))
        cues = [dict(b=0, s=1, m="Biz sabah"), dict(b=1.1, s=3, m="gələcəyik."),
                dict(b=3, s=5, m="Sizi harada gözləyək?")]
        g = S.frazalar(np.column_stack((x, x)), cues)
        self.assertEqual([q["voice"] for q in g], [S.ASAGI, S.YUXARI])
        self.assertEqual(g[0]["m"], "Biz sabah gələcəyik.")
        self.assertEqual(g[0]["s"], 3)

    def test_butov(self):
        g = [dict(b=0, s=1), dict(b=1, s=2)]
        with self.assertRaises(ValueError):
            S.plan(g, [dalga(180)], 2)
        with self.assertRaises(ValueError):
            S.plan(g, [dalga(180), dalga(160, 2)], 2)
        with self.assertRaises(ValueError):
            S.plan(g, [dalga(180), np.zeros(40000)], 2)
        p = S.plan(g, [dalga(180, .9), dalga(160, .8)], 2)
        self.assertGreater(p[0][0], 0)
        self.assertLess(p[0][0]+len(p[0][1]), p[1][0])
        self.assertLess(p[1][0]+len(p[1][1]), 2*S.SR)

    def test_original(self):
        x = np.full((4*S.SR, 2), [.13, -.13], dtype="f")
        y = S.qarisdir(x.copy(), [(S.SR, dalga(144))])
        np.testing.assert_array_equal(y[:S.SR//2], x[:S.SR//2])
        np.testing.assert_array_equal(y[3*S.SR:], x[3*S.SR:])
        self.assertAlmostEqual(y[S.SR, 0], .13*.18, places=5)
        self.assertGreater(np.std(y[S.SR:2*S.SR, 0]), .1)
        self.assertLess(np.abs(y).max(), 1)

    def test_musahibe(self):
        x = np.concatenate((dalga(128, 5), dalga(191, 3)))
        groups = S.frazalar(np.column_stack((x, x)), [
            dict(b=0, s=5, m="Dedim ki,"),
            dict(b=5, s=8, m="biz tələsmirik.")])
        self.assertEqual(len(groups), 1)
        self.assertEqual(groups[0]["voice"], S.ASAGI)
        p = S.plan(groups, [dalga(148, 6)], 8)
        self.assertGreater(p[0][0], S.SR)
        self.assertLess(p[0][0]+len(p[0][1]), 8*S.SR)

    def test_nefes(self):
        x = np.full((4*S.SR, 2), .25, dtype="f")
        y = S.qarisdir(x, [(0, dalga(135)), (int(S.SR*1.4), dalga(135))])
        self.assertAlmostEqual(y[int(S.SR*1.2), 0], .024, places=5)
        self.assertAlmostEqual(y[-1, 0], .25, places=5)

    def test_sual_cavab(self):
        x = dalga(125, 12)
        g = S.frazalar(np.column_stack((x, x)), [
            dict(b=0, s=4, m="Hansı addımı atdınız?"),
            dict(b=4.4, s=8, m="Görüş keçirdik."),
            dict(b=8.3, s=12, m="Razılığa gəldik.")])
        self.assertEqual([q["cavab"] for q in g], [False, True, True])
        self.assertEqual([q["kecid"] for q in g], [False, True, False])
        self.assertTrue(all(q["voice"] == S.ASAGI for q in g))

    def test_pik(self):
        x = dalga(144)
        x[222] = 1
        y = S.qarisdir(np.full((S.SR,2), .7, dtype="f"), [(0,x)])
        self.assertLess(np.abs(y).max(),1)
        self.assertGreater(np.std(y), .1)

    def test_ton(self):
        for v, q, a in [(S.ASAGI,24,6),(S.YUXARI,10,2)]:
            self.assertEqual(S.ses_tonu(dict(voice=v, m="«Davam edəcəksiniz?»")), q)
            self.assertEqual(S.ses_tonu(dict(voice=v, m="Bəli.", cavab=True)), a)
        self.assertEqual(S.ses_tonu(dict(voice=S.ASAGI, m="Bu gün görüşdük.")),6)


class Replika(unittest.TestCase):
    def test_qayidan_danisan_ve_son_fasile(self):
        x = np.concatenate((dalga(130, 2), dalga(200, 2), dalga(210, 4)))
        cues = [dict(b=b, s=b+2, m="Davam edin.", danisan=kim, registr="aşağı")
                for b, kim in [(0, "A"), (2, "B"), (4, "A")]]
        g = S.frazalar(np.column_stack((x, x)), cues)
        self.assertEqual([a["voice"] for a in g], [S.ASAGI]*3)
        self.assertEqual([a["ferq"] for a in g], [0, -14, 0])
        # CI-də ffmpeg yoxdur. Burada planın verdiyi tempi və vaxtı
        # yoxla, nümunənin uzunluğunu həmin tempə görə hesabla.
        def suret(args, data):
            tempo = float(args[-1].split("=")[1])
            self.assertGreater(tempo, 1)
            self.assertLessEqual(tempo, 1.22)
            return dalga(145, len(data)/4/S.SR/tempo).tobytes()
        with patch.object(S, "oxu", side_effect=suret) as cevir:
            p = S.plan(g, [dalga(145), dalga(130), dalga(145, 3.4)], 8)
            cevir.assert_called_once()
        self.assertGreaterEqual(p[-1][0], 4*S.SR)
        self.assertLessEqual(p[-1][0]+len(p[-1][1]), 7.16*S.SR)
        with self.assertRaises(ValueError):
            S.plan(g, [dalga(145), dalga(130), dalga(145, 3.4)], 6)
