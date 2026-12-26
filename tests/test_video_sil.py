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

    def warm(self, shapes):
        self.olcu = shapes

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

    @staticmethod
    def oxsar(a, b, giris, temiz):
        """Yazının yerində iki şəklin naxışı nə qədər eynidir: 1 tam eyni, 0 əlaqəsiz."""
        yer = np.abs(giris.astype(int) - temiz).max(axis=2) > 25
        return float(np.corrcoef(a[yer].ravel().astype(float), b[yer].ravel().astype(float))[0, 1])

    def test_suruselen_kamerada_esl_arxa_fon_qayidir(self):
        temiz = [self.yer[0][20 + 5 * i:20 + 5 * i + H, 15 + 2 * i:15 + 2 * i + W].copy() for i in range(75)]
        giris, cixis, plan, _ = self.isle(temiz, [True] * 75)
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
        for i in (39, 40, 41, 60):
            oz, kohne = [self.oxsar(cixis[i], temiz[n], giris[i], temiz[i]) for n in (i, 79 - i)]
            self.assertLess(kohne, .4)
            self.assertGreater(oz, kohne)
            # Hərflərin rəngi heç yerdə qalmır.
            b, g, r = [cixis[i][:, :, k].astype(int) for k in range(3)]
            self.assertEqual(int(((r > 205) & (b > 205) & (g < 90)).sum()), 0)

    def test_eyni_plana_qayidanda_yeniden_cekilmir(self):
        temiz = [self.yer[(i // 25) % 2][100:100 + H, 50:50 + W].copy() for i in range(125)]
        _, _, _, evez = self.isle(temiz, [True] * 125)
        self.assertLessEqual(evez.say, 3)

    def test_bezen_gorunmeyen_loqo_fona_cevrilmir(self):
        temiz = [self.yer[0][20 + 3 * i:20 + 3 * i + H, 50:50 + W].copy() for i in range(120)]
        # Tapıcı işıqlı səhnədə ağ loqonu iki saniyə görmür.
        esl, kor = Evez.lines, {"say": 0}

        def lines(evez, im):
            kor["say"] += 1
            return [] if 9 <= kor["say"] <= 20 else esl(evez, im)
        with mock.patch.object(Evez, "lines", lines):
            _, cixis, *_ = self.isle(temiz, [True] * 120)
        for c in cixis:
            b, g, r = [c[:, :, k].astype(int) for k in range(3)]
            self.assertEqual(int(((r > 205) & (b > 205) & (g < 90)).sum()), 0)

    def test_yazinin_yanindaki_nisan_da_silinir(self):
        temiz = [self.yer[0][20 + 4 * i:20 + 4 * i + H, 15 + 3 * i:15 + 3 * i + W].copy() for i in range(75)]

        def nisanli(im, metn="AZ"):
            cv.putText(im, metn, (150, 310), cv.FONT_HERSHEY_SIMPLEX, 1.7, (255, 0, 255), 5, cv.LINE_AA)
            cv.circle(im, (122, 292), 17, (255, 255, 255), 4, cv.LINE_AA)
            return im
        with mock.patch.object(type(self), "yaz", staticmethod(nisanli)):
            _, cixis, *_ = self.isle(temiz, [True] * 75)
        for c, t in zip(cixis, temiz):
            # Səhnədə belə ağ rəng yoxdur: qalan hər ağ piksel nişandandır.
            self.assertEqual(int((c[270:315, 100:145].min(axis=2) > 225).sum()), 0)

    @staticmethod
    def loqo(im, metn=None):
        cv.circle(im, (90, 300), 24, (255, 255, 255), 5, cv.LINE_AA)
        cv.putText(im, "xeber.az", (125, 312), cv.FONT_HERSHEY_SIMPLEX, 1.2, (255, 255, 255), 5, cv.LINE_AA)
        return im

    def loqolu(self, temiz, **ayar):
        with mock.patch.object(type(self), "yaz", staticmethod(self.loqo)):
            return self.isle(temiz, [True] * len(temiz), zolaqlar=[], ortuk=[[.15, .42, .7, .1]], **ayar)

    def test_loqonun_yalniz_herfleri_silinir(self):
        temiz = [self.yer[0][20 + 4 * i:20 + 4 * i + H, 15 + 3 * i:15 + 3 * i + W].copy() for i in range(75)]
        for i, k in enumerate(temiz): # loqonun arxasından adam keçir
            cv.rectangle(k, (40 + 3 * i, 230), (75 + 3 * i, 400), (20, 210, 200), -1)
        giris, cixis, plan, evez = self.loqolu(temiz)
        self.assertTrue(plan.strokes.any())
        self.assertFalse(plan.always.any())
        for g, c, t in zip(giris[5:70:8], cixis[5:70:8], temiz[5:70:8]):
            self.assertEqual(int((c[265:335, 60:320].min(axis=2) > 225).sum()), 0)
            # Halqanın içi və ətraf əsl görüntüdür, ona toxunulmur.
            self.assertLessEqual(int(np.abs(c[293:307, 83:97].astype(int) - t[293:307, 83:97]).max()), 3)
            # Keçən adamın rəngi hərfin yerində də qalır.
            self.assertLess(self.ferq(c, t, g), 22)

    def test_uydurma_cizgi_cekilmir(self):
        temiz = [self.yer[0][20 + 4 * i:20 + 4 * i + H, 50:50 + W].copy() for i in range(75)]
        with mock.patch.object(Evez, "paint", lambda s, im, hole: np.zeros_like(im)):
            _, cixis, plan, _ = self.loqolu(temiz)
        self.assertTrue(plan.strokes.any())
        # Rəng həmişə hərfin yanındakı əsl görüntünün rəngləri arasında qalır.
        for c, t in zip(cixis, temiz):
            self.assertGreater(int(c[265:335, 60:320].min()), int(t[250:350, 45:335].min()) - 12)

    def test_hamar_yerde_herfin_kenar_izi_de_silinir(self):
        temiz = [self.yer[0][20 + 4 * i:20 + 4 * i + H, 50:50 + W].copy() for i in range(75)]
        for k in temiz[30:45]:
            k[230:370] = (170, 172, 168)
        iz = cv.dilate(self.loqo(np.zeros((H, W, 3), np.uint8)), np.ones((7, 7), np.uint8))[:, :, 0] > 0
        dama = (np.indices((H, W)).sum(axis=0) // 2 % 2 * 2 - 1) * 14

        def izli(im, metn=None):
            im[iz] = np.clip(im[iz].astype(int) + dama[iz][:, None], 0, 255)
            return self.loqo(im)
        with mock.patch.object(type(self), "yaz", staticmethod(izli)):
            _, cixis, plan, _ = self.isle(temiz, [True] * 75, zolaqlar=[], ortuk=[[.15, .42, .7, .1]])
        self.assertTrue(plan.strokes.any())
        self.assertLess(float(np.abs(cixis[37][265:335, 60:320].astype(int) - temiz[37][265:335, 60:320]).mean()), 2)

    def test_hamar_yerden_kecen_nazik_xett_qalir(self):
        kalem = self.m.Pen.__new__(self.m.Pen)
        kalem.crumb = 7
        divar = np.full((94, 260, 3), 150, np.uint8)
        cv.line(divar, (0, 60), (260, 40), (110, 112, 108), 3, cv.LINE_AA)
        herf = np.zeros((94, 260), np.uint8)
        herf[35:60, 60:90] = herf[35:60, 120:150] = 1
        self.assertLess(int(np.abs(kalem.even(divar, herf).astype(int) - divar).max()), 8)

    def test_vaxt_catmayanda_aradaki_kadrlar_da_temizdir(self):
        temiz = [self.yer[0][20 + 2 * i:20 + 2 * i + H, 50:50 + W].copy() for i in range(75)]
        with mock.patch.object(self.m.Pen, "AREA", 9000), mock.patch.object(self.m.time, "monotonic", side_effect=iter(range(10 ** 6))):
            giris, cixis, _, evez = self.loqolu(temiz)
        self.assertLess(evez.say, 60)
        for c in cixis:
            self.assertEqual(int((c[265:335, 60:320].min(axis=2) > 225).sum()), 0)

    def test_yalniz_loqo_silinende_hereket_hesablanmir_kadrlar_eynidir(self):
        temiz = [self.yer[0][20 + 4 * i:20 + 4 * i + H, 15 + 3 * i:15 + 3 * i + W].copy() for i in range(75)]
        with mock.patch.object(self.m.Motion, "pair", side_effect=AssertionError("artıq iş")):
            giris, cixis, plan, evez = self.loqolu(temiz)
        self.assertTrue(plan.strokes.any())
        uzun = self.m.Paint(W, H, FPS, plan, evez, 20, len(giris))
        self.assertEqual(uzun.windows, [])
        uzun.windows = [None] # bütün hərəkət hesablanan yol
        kohne = []
        self.assertEqual(uzun.run(iter(giris), kohne.append), len(giris))
        self.assertTrue(all(np.array_equal(a, b) for a, b in zip(cixis, kohne)))

    def test_secilmeyen_loqonun_butun_yeri_silinir(self):
        # Hərəkətsiz görüntüdə loqonun hərfi səhnədən ayrılmır.
        temiz = [self.yer[0][:H, :W].copy() for _ in range(40)]
        _, _, plan, _ = self.loqolu(temiz)
        self.assertFalse(plan.strokes.any())
        self.assertTrue(plan.always.any())
        # Birinci cəhd alınmayanda da bütün yer götürülür.
        temiz = [self.yer[0][20 + 4 * i:20 + 4 * i + H, 50:50 + W].copy() for i in range(75)]
        _, _, plan, _ = self.loqolu(temiz, guc=1)
        self.assertFalse(plan.strokes.any())

    def test_qorunan_yer_deyismir(self):
        temiz = [self.yer[0][:H, :W].copy() for _ in range(20)]
        giris, cixis, *_ = self.isle(temiz, [True] * 20, yazilar=[[.1, .3, .4, .3]])
        l, t, r, b = int(.12 * W), int(.32 * H), int(.48 * W), int(.58 * H)
        self.assertEqual(int(np.abs(cixis[10].astype(int) - giris[10])[t:b, l:r].max()), 0)

    def test_menbenin_nazik_cercevesi_silinir(self):
        temiz = [self.yer[0][20 + 9 * i:20 + 9 * i + H, 15 + 6 * i:15 + 6 * i + W].copy() for i in range(20)]

        def xett(im):
            reng = (150, 140, 20)
            for a, b in (((8, 24), (8, 616)), ((351, 24), (351, 616)), ((24, 8), (335, 8)), ((24, 631), (335, 631))):
                cv.line(im, a, b, reng, 3)
            for merkez, bucaq in (((24, 24), 180), ((335, 24), 270), ((24, 615), 90), ((335, 615), 0)):
                cv.ellipse(im, merkez, (16, 16), bucaq, 0, 90, reng, 3, cv.LINE_AA)
            # Sıxılmış videoda rəng yan piksellərə də keçir.
            y, *cr = cv.split(cv.cvtColor(im, cv.COLOR_BGR2YCrCb))
            cr = [cv.resize(cv.resize(q, (W // 2, H // 2), interpolation=cv.INTER_AREA), (W, H)) for q in cr]
            return cv.cvtColor(cv.merge([y, *cr]), cv.COLOR_YCrCb2BGR)

        def calar(im):
            b, g, r = [im[:, :, i].astype(np.float32) for i in range(3)]
            return cv.blur((b + g) / 2 - r, (5, 5))
        giris = [xett(k.copy()) for k in temiz]
        hasiye = self.m.Border(W, H, giris)
        self.assertEqual(len(hasiye.lines), 4)
        for g, t in zip(giris, temiz):
            c = hasiye.clear(g)
            self.assertLess(self.ferq(c, t, g), 9)
            self.assertGreater(self.ferq(g, t, g), 25)
            # Eyni yer çərçivəsiz kadrda da bağlanır. Aradakı fərq yalnız xəttin
            # sızan rəngidir: nə künclərdə, nə də kənarlarda ləkə qalmır.
            self.assertGreater(np.abs(calar(g) - calar(t)).max(), 60)
            self.assertLess(np.abs(calar(c) - calar(hasiye.clear(t))).max(), 12)
            self.assertEqual(int(np.abs(c.astype(int) - g)[40:600, 30:330].max()), 0)
        saxla = hasiye.clear(giris[0], [(0, 200, 40, 300)])
        self.assertEqual(int(np.abs(saxla.astype(int) - giris[0])[200:300, :40].max()), 0)

    def test_sehnenin_oz_xetti_cerceve_sayilmir(self):
        # Hərəkətsiz çəkilişdə bir dirək, sonra iki dirək: çərçivə deyil.
        yer = self.yer[0][:H, :W].copy()
        for x in (10, 348):
            cv.line(yer, (x, 0), (x, H), (230, 230, 230), 3)
            hasiye = self.m.Border(W, H, [yer.copy() for _ in range(12)])
            self.assertEqual(hasiye.lines, [])
            self.assertIs(hasiye.clear(yer), yer)

    def test_deyisen_yazi_altyazi_kimi_taninir(self):
        plan = self.m.Plan(W, H, 8, 32)
        kadr = [cv.resize(self.yaz(self.yer[0][:H, :W].copy(), s), (plan.lw, plan.lh), interpolation=cv.INTER_AREA)
                for s in ("BU GUN", "HAMI", "GELDI SIZ", "NECE") for _ in range(8)]
        q = self.m.captions("", plan, {"zolaqlar": [QUTU]}, Evez(self.m), kadr)[0]
        self.assertEqual(q["metn"], 4)
        q = self.m.captions("", plan, {"zolaqlar": [QUTU]}, Evez(self.m), kadr[:8] * 4)[0]
        self.assertEqual(q["metn"], 1)

    def axtar(self, kadrlar, lovheler=(), **ayar):
        plan = self.m.Plan(W, H, len(kadrlar) / 6)
        baxis = [cv.resize(k, (plan.lw, plan.lh), interpolation=cv.INTER_AREA) for k in kadrlar]
        return self.m.search("", plan, {"zolaqlar": [], "ortuk": [], "yazilar": [], **ayar}, Evez(self.m), list(lovheler), baxis)

    def test_deyisen_altyazi_loqo_kimi_silinmir(self):
        # 2135217969022353852: söz-söz dəyişən yazı loqo sayılmış, hərflərin yarısı qalmışdı.
        sozler = ("BU GUN", "HAMI", "GELDI SIZ", "NE") * 3
        kadr = [self.yaz(self.yer[0][20 + 3 * i:20 + 3 * i + H, 50:50 + W].copy(), sozler[i // 6]) for i in range(72)]
        plan = self.axtar(kadr, ortuk=[QUTU])
        self.assertFalse(plan.strokes.any())
        self.assertFalse(plan.always.any())
        for i in (3, 21, 39, 69):
            b, g, r = [cv.resize(kadr[i], (plan.lw, plan.lh), interpolation=cv.INTER_AREA)[:, :, k].astype(int) for k in range(3)]
            herf = (r > 200) & (b > 200) & (g < 90)
            self.assertGreater(int(herf.sum()), 20)
            self.assertEqual(int((herf & (plan.masks[i] == 0)).sum()), 0)

    def test_fonsuz_yazinin_yeri_butov_boyanmir(self):
        kadr = [self.yaz(self.yer[0][20 + 5 * i:20 + 5 * i + H, 50:50 + W].copy(), "NE") for i in range(60)]
        genis = [.02, .4, .96, .16]
        plan = self.axtar(kadr, [genis])
        self.assertFalse(plan.always.any())
        self.assertLess(float((plan.masks[30] > 0).mean()), .5 * genis[2] * genis[3])
        # Öz fonu olan zolaq isə bütöv gedir.
        for k in kadr:
            k[256:358, 7:353] = (90, 40, 20)
            self.yaz(k, "NE")
        self.assertGreater(float((self.axtar(kadr, [genis]).always > 0).mean()), .9 * genis[2] * genis[3])

    def test_yazinin_lovhesi_de_silinir(self):
        # Sarı lövhənin yalnız hərfləri silinəndə boş lövhə ekranda qalırdı.
        im = self.yer[0][:H, :W].copy()
        im[250:330, 40:320] = (30, 200, 240)
        l, t, r, b = self.m.panel(im, (60, 268, 290, 314))
        self.assertTrue(l <= 40 and t <= 250 and r >= 320 and b >= 330)
        self.assertTrue(l > 25 and t > 235 and r < 335 and b < 345)
        # Mərkəzdə duran sətrin yarısı tapılanda o biri yarısı da götürülür.
        tam = [(100, 5, 300, 30)], [(60, 5, 340, 30)], [(150, 5, 250, 30)]
        q = self.m.centred([*tam, [], [(60, 5, 180, 30)]], 400)
        self.assertEqual([list(r) for r in q[:4]], [*map(list, tam), []])
        self.assertEqual(q[4][0][::2], (60, 340))
        # Hamar divar lövhə deyil.
        im[:] = 120
        self.assertEqual(self.m.panel(im, (60, 268, 290, 314)), (60, 268, 290, 314))

    def test_sabit_setrin_yarisi_silinmir(self):
        # tg-azxeber1/66878: qırmızı lövhənin solu silinmiş, sağı qalmışdı.
        plan = self.m.Plan(W, H, 8)
        setir = [[(20, 300, 340, 330)] for _ in range(48)]
        bos = np.zeros((plan.lh, plan.lw), np.uint8)
        def maska(son):
            m = bos.copy()
            m[290:340, 10:son] = 255
            return [m] * 48
        self.assertTrue(self.m.halves(setir, maska(190), bos))
        self.assertFalse(self.m.halves(setir, maska(350), bos))
        self.assertFalse(self.m.halves(setir, [bos] * 48, bos))
        # Səhnədə bir an görünən yazı sabit sətir deyil.
        self.assertFalse(self.m.halves(setir[:3] + [[]] * 45, maska(190), bos))

    def test_olcu_setrin_hamisini_ve_lovhesini_tapir(self):
        plan = self.m.Plan(W, H, 8, 32)
        yarim = [.1, .42, .3, .12]
        sade = [cv.resize(self.yaz(self.yer[0][4 * i:4 * i + H, :W].copy()), (plan.lw, plan.lh), interpolation=cv.INTER_AREA) for i in range(32)]
        q = self.m.captions("", plan, {"zolaqlar": [yarim]}, Evez(self.m), sade)[0]
        self.assertGreater(q["xett"][2], 1.5 * yarim[2])
        self.assertFalse(q["lovhe"])
        lovhe = []
        for i in range(32):
            k = self.yer[0][4 * i:4 * i + H, :W].copy()
            k[245:335, 30:330] = (30, 200, 240)
            cv.putText(k, "YER ADI", (60, 310), cv.FONT_HERSHEY_SIMPLEX, 1.7, (255, 0, 255), 5, cv.LINE_AA)
            lovhe.append(cv.resize(k, (plan.lw, plan.lh), interpolation=cv.INTER_AREA))
        q = self.m.captions("", plan, {"zolaqlar": [yarim]}, Evez(self.m), lovhe)[0]
        self.assertTrue(q["lovhe"])
        self.assertLessEqual(q["xett"][0], 31 / W)

    def test_siyahinin_setirleri_sayilir(self):
        # X 2129477512694473003: qolların 1–10 siyahısı, adlar aşağıdan bir-bir açılır.
        rng = np.random.default_rng(3)

        def baxislar(n, addim, acilir=True, sol=30):
            out = []
            for i in range(32):
                acilan = 1 + i * n // 32 if acilir else n
                row = [(sol, 300 + addim * k, sol + 90 + 12 * (k % 4), 314 + addim * k) for k in range(n - acilan, n)]
                # Səhnənin reklam lövhəsi hər dəfə başqa yerdədir.
                x, y = rng.integers(0, 200), rng.integers(300, 540)
                out.append(row + [(x, y, x + 80, y + 14)])
            return out
        qutu = (28, 296, 170, 548)
        q = self.m.listed(baxislar(10, 25), qutu, 360, 640)
        self.assertGreaterEqual(q["setir"], 8)
        self.assertTrue(q["sira"])
        x, y, w, h = q["yer"]
        self.assertLess(x * 360, 40)
        self.assertGreater((x + w) * 360, 140)
        self.assertGreater((y + h) * 640, 538)
        # Üç sətirlik lövhə və bir-birini əvəz edən altyazı siyahı deyil.
        self.assertFalse(self.m.listed(baxislar(3, 25, False), qutu, 360, 640)["sira"])
        tek = [[(60, 400, 60 + 40 * (1 + i % 5), 416)] for i in range(32)]
        q = self.m.listed(tek, qutu, 360, 640)
        self.assertEqual((q["setir"], q["sira"]), (1, False))
        self.assertEqual(self.m.listed([[]] * 32, qutu, 360, 640), {"setir": 0, "sira": False})
        # Yekun cədvəl yalnız videonun sonunda görünür.
        for gorunen in (4, 6):
            q = self.m.listed([[]] * (32 - gorunen) + baxislar(10, 25, False)[:gorunen], qutu, 360, 640)
            self.assertGreaterEqual(q["setir"], 9)
            self.assertTrue(q["sira"])
        # Beşliyin sonuncu adı az qalmış görünür.
        q = self.m.listed([[(30, 300 + 25 * k, 130, 314 + 25 * k) for k in range(1 + i * 5 // 32)] for i in range(32)], qutu, 360, 640)
        self.assertEqual((q["setir"], q["sira"]), (5, True))

    def test_yazinin_oz_fonu_olculur(self):
        plan = self.m.Plan(W, H, 8, 32)
        kadr = {False: [], True: []}
        for i in range(32):
            for fon in kadr:
                k = self.yer[i // 8 % 2][9 * i:9 * i + H, 5 * i:5 * i + W].copy()
                if fon:
                    k[256:358, 7:353] = (90, 40, 20)
                kadr[fon].append(cv.resize(self.yaz(k), (plan.lw, plan.lh), interpolation=cv.INTER_AREA))
        for fon in kadr:
            self.assertIs(self.m.captions("", plan, {"zolaqlar": [QUTU]}, Evez(self.m), kadr[fon])[0]["fon"], fon)
        # tg-aztv_resmi/50607: mavi lövhə videonun dörddə birində görünür.
        bos = [cv.resize(self.yer[1][9 * i:9 * i + H, 5 * i:5 * i + W], (plan.lw, plan.lh), interpolation=cv.INTER_AREA) for i in range(32)]
        q = self.m.captions("", plan, {"zolaqlar": [QUTU]}, Evez(self.m), bos[:11] + kadr[True][11:21] + bos[21:])[0]
        self.assertEqual((q["kadr"], q["fon"]), (10, True))
        # Lövhənin yanındakı daimi nişan onu fonsuz göstərmir.
        nisan = [k.copy() for k in bos[:11] + kadr[True][11:21] + bos[21:]]
        model = Evez(self.m)
        satir = model.lines
        x0, y0, x1, y1 = plan.rect(QUTU)

        def lines(part):
            # Nişan ölçülən sahədən bir az yuxarıdadır və bütün baxışlarda görünür.
            ust = plan.zone(QUTU)[4]
            return list(satir(part)) + [(x0, y0 - 9 - ust, x0 + 20, y0 - 3 - ust)]
        model.lines = lines
        q = self.m.captions("", plan, {"zolaqlar": [QUTU]}, model, nisan)[0]
        self.assertEqual((q["kadr"], q["fon"]), (32, True))
        # Az baxışda və ya sakit səhnədə fon müəyyən olmur.
        q = self.m.captions("", plan, {"zolaqlar": [QUTU]}, Evez(self.m), bos[:11] + kadr[True][11:16] + bos[16:])[0]
        self.assertEqual((q["kadr"], q["fon"]), (5, None))
        self.assertTrue(self.m.Strokes(plan).plate(QUTU))

    def test_hereketli_goruntude_lovhe_kadr_kadr_silinir(self):
        # tg-azxeber1/66878: qırmızı lövhənin yerində göyümtül zolaq qalırdı.
        n = 60
        temiz = [self.yer[0][20 + 3 * i:20 + 3 * i + H, 2 * i:2 * i + W].copy() for i in range(n)]
        temiz[40:] = [self.yer[1][100 + 2 * i:100 + 2 * i + H, i:i + W].copy() for i in range(40, n)]
        giris = []
        for k in temiz:
            k = k.copy()
            k[258:326, 30:330] = (40, 30, 225)
            cv.putText(k, "YER ADI", (60, 310), cv.FONT_HERSHEY_SIMPLEX, 1.7, (255, 0, 255), 5, cv.LINE_AA)
            giris.append(k)
        plan = self.m.Plan(W, H, n / FPS)
        addim = FPS / plan.rate
        baxis = [cv.resize(giris[min(n - 1, round(i * addim))], (plan.lw, plan.lh), interpolation=cv.INTER_AREA) for i in range(int(n / addim))]
        evez = Evez(self.m)
        # Ölçü sətrin yalnız əvvəlini göstərir, lövhə yenə bütöv gedir.
        self.m.search("", plan, {"zolaqlar": [], "ortuk": [[.12, .41, .35, .1]], "yazilar": []}, evez, [], baxis)
        self.m.frame_by_frame(plan)
        for addim in (1, 4):
            cixis = []
            p = self.m.Paint(W, H, FPS, plan, evez, 20, n)
            p.pen.pace = lambda: setattr(p.pen, "step", addim)
            self.assertEqual(p.run(iter(giris), cixis.append), n)
            self.assertEqual(len(cixis), n)
            # Eyni yer lövhəsiz videoda da çəkilir. Nəticə eynidirsə, lövhənin
            # rəngi arxa fona heç keçməyib.
            lovhesiz = []
            p = self.m.Paint(W, H, FPS, plan, evez, 20, n)
            p.pen.pace = lambda: setattr(p.pen, "step", addim)
            p.run(iter(temiz), lovhesiz.append)
            for i in range(n):
                q = cixis[i][250:334, 20:340].astype(int)
                self.assertLess(np.abs(q - lovhesiz[i][250:334, 20:340]).mean(axis=(0, 1)).max(), 1, (addim, i))
                for reng in ((40, 30, 225), (255, 0, 255)):
                    self.assertEqual(int((np.abs(q - reng).max(axis=2) < 40).sum()), 0, (addim, i))
                self.assertLess(np.abs(q - temiz[i][250:334, 20:340]).mean(), 30, (addim, i))
                self.assertEqual(int(np.abs(cixis[i][360:].astype(int) - temiz[i][360:]).max()), 0)

    def test_enli_lovhenin_ortasinda_xett_qalmir(self):
        # Yuxarısı ağ, aşağısı tünd səhnə, sərhədi lövhənin altındadır. Düzgün
        # çəkilmiş arxa fonu rəng həddi heç yerdə dəyişməməlidir.
        y, x = np.mgrid[0:160, 0:320]
        yer = np.zeros((160, 320), np.uint8)
        yer[45:115, 20:300] = 1
        pen = self.m.Pen
        # Tam ağ və tam qara da: 255-i keçən rəng 0 olub sarı ştrix verirdi.
        for isiq, tund in ((225, 40), (255, 0), (255, 255)):
            temiz = np.where((y < 60 + x // 8)[:, :, None], isiq, tund).astype(np.uint8).repeat(3, axis=2)
            giris = temiz.copy()
            giris[yer > 0] = (40, 30, 225)
            asagi, yuxari = pen.beside(giris, self.m.soft(giris, yer), yer, pen.reach(yer))
            goren = np.minimum(np.maximum(temiz, asagi), yuxari).astype(int)
            self.assertLessEqual(int(np.abs(goren - temiz)[yer > 0].max()), 2, (isiq, tund))

    def test_cox_boyuk_yer_kadr_kadr_da_cekilmir(self):
        plan = self.m.Plan(W, H, 4)
        plan.put(plan.always, plan.rect([0, .3, 1, .4]))
        self.assertRaises(self.m.Heavy, self.m.frame_by_frame, plan)
        self.assertFalse(plan.moving)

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
