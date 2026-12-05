"""X yazıçısı və ortaq Gemini kvotası (2026-12-03 auditi, docs/proses-xeritesi.md boşluq 7). Koordinatorun sırası (x_yazici.X_SIRA):
flash (öz 20/gün payı, iki açar) → Gemma (yalnız mətn sorğusu) → lite (yalnız qısa video seçimi, açar 1-in lite tutumunun 20%-i, açar 2-də
0%). Şəkilli sorğu Gemma-ya getmir. «Lite əvvəl» variantı rədd edildi: X-ə açar 1-in lite tutumunun 80%-ni verirdi, video isə lite-a
söykənir (02.12-də lite bitdiyi üçün dayandı). Ölçü (24 saat, 88 iş): 64 uğurlu sorğu — 57 lite, 7 flash, şəkilli 0."""
import contextlib
import io
import importlib.util
import json
import os
import pathlib
import tempfile
import unittest
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parent.parent
_spec = importlib.util.spec_from_file_location("x_yazici_pay", ROOT / ".github" / "scripts" / "x_yazici.py")
xy = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(xy)

LITE = "gemini-3.5-flash-lite"


def defter(**d):
    f = pathlib.Path(tempfile.mkdtemp()) / "gemini.json"
    f.write_text(json.dumps({"gun": xy._kvota_gunu(), "n": {}, "m": {}, "bitib": {}, "limit": {}, **d}), encoding="utf-8")
    return str(f)


def ok(text="[]"):
    return io.BytesIO(json.dumps({"candidates": [{"content": {"parts": [{"text": text}]}}]}).encode("utf-8"))


def kvota(req):
    return xy.urllib.error.HTTPError(req.full_url, 429, "x", {}, io.BytesIO(b'{"error":{"message":"You exceeded your current quota"}}'))


class LitePayTest(unittest.TestCase):
    def test_x_may_use_at_most_20_percent_of_key_1_lite_and_never_past_80_percent_of_it(self):
        with mock.patch.dict(os.environ, {}, clear=False):
            os.environ.pop("X_PAY", None)
            self.assertEqual(xy.lite_pay([LITE], defter(m={"X yazıçısı (lite)": 99})), "")
            self.assertEqual(xy.lite_pay([LITE], defter(m={"X yazıçısı (lite)": 100})),
                             "X yazıçısının bu gün 100 lite sorğusu (açar 1-in lite tutumu ~500, X üçün hədd 20%)")
            self.assertEqual(xy.lite_pay([LITE], defter(m={"X yazıçısı": 300})), "", "X-in flash/Gemma sərfi lite payına sayılmır")
            self.assertEqual(xy.lite_pay([LITE], defter(n={LITE: 400})),
                             "açar 1-də kvota günündə 400 lite sorğusu (tutum ~500; 80%-dən sonrası video xəttinindir)")
            self.assertTrue(xy.lite_pay([LITE], defter(n={LITE: 10}, bitib={LITE: 1})), "günlük limiti bitən model limitinə bərabər sayılır")
            self.assertEqual(xy.lite_pay([LITE], defter(n={f"{LITE} (açar 2)": 500})), "", "açar 2-nin sərfi açar 1-in payına sayılmır")

    def test_no_ledger_an_old_day_or_the_switch_keep_the_gate_open(self):
        self.assertEqual(xy.lite_pay([LITE], "/yoxdur.json"), "")
        old = pathlib.Path(defter(m={"X yazıçısı (lite)": 499}))
        d = json.loads(old.read_text(encoding="utf-8"))
        d["gun"] = "2000-01-01"
        old.write_text(json.dumps(d), encoding="utf-8")
        self.assertEqual(xy.lite_pay([LITE], str(old)), "", "köhnə kvota günü: sayğac yenidir")
        with mock.patch.dict(os.environ, {"X_PAY": "0"}):
            self.assertEqual(xy.lite_pay([LITE], defter(m={"X yazıçısı (lite)": 499})), "")


class SiraTest(unittest.TestCase):
    """flash → Gemma → lite: saxta Gemini (model siyahısı və cavab modelə görə)."""

    def run_ask(self, cavab, lite=False, images=None, env=None, gemma_list=("gemma-4-31b-it", "gemma-4-26b-a4b-it")):
        calls, out = [], io.StringIO()

        def urlopen(req, timeout=None):
            model = req.full_url.rsplit("/", 1)[-1].split(":")[0]
            calls.append((model, req.headers.get("X-goog-api-key"), json.loads(req.data)["generationConfig"].get("responseMimeType")))
            r = cavab(model, req.headers.get("X-goog-api-key"))
            if r is None:
                raise kvota(req)
            return ok(r)

        def models(key, lite=False):
            return ["new-flash-lite"] if lite else ["b-flash", "a-flash"]
        with mock.patch.object(xy, "_safe_models", models), mock.patch.object(xy, "_safe_gemma", lambda key: list(gemma_list)), \
             mock.patch.object(xy, "GEMINI_MODEL", ""), mock.patch.object(xy, "X_GEMMA", True), mock.patch.object(xy.time, "sleep"), \
             mock.patch.object(xy.urllib.request, "urlopen", urlopen), mock.patch.dict(os.environ, {"GEMINI_SAY_FAYL": "", **(env or {})}), \
             contextlib.redirect_stdout(out):
            os.environ.pop("GEMINI_API_KEY_2", None) if "GEMINI_API_KEY_2" not in (env or {}) else None
            xy.gunluk_bitdi.clear()
            got = xy.ask_gemini("p", "k1", 100, lite=lite, images=images)
        return got, calls, out.getvalue()

    def test_flash_first_then_gemma_without_json_mode_its_frame_removed(self):
        got, calls, out = self.run_ask(lambda m, k: '```json\n[{"id": "1"}]\n```' if m.startswith("gemma") else None)
        self.assertEqual(got, '[{"id": "1"}]', "Gemma-nın ```json çərçivəsi atılır")
        self.assertEqual([c[0] for c in calls], ["b-flash", "a-flash", "gemma-4-31b-it"])
        self.assertEqual([c[2] for c in calls], ["application/json", "application/json", None], "Gemma JSON rejimini dəstəkləmir")
        self.assertIn("Model: gemma-4-31b-it — GEMMA (flash cavab vermədi)", out)
        # flash cavab verirsə Gemma soruşulmur
        got, calls, _ = self.run_ask(lambda m, k: "[]")
        self.assertEqual([c[0] for c in calls], ["b-flash"])

    def test_news_text_never_uses_lite_reels_use_it_last_and_only_with_key_1(self):
        hech = lambda m, k: "[]" if "lite" in m else None
        got, calls, _ = self.run_ask(hech)
        self.assertEqual(got, "", "xəbər yazısı lite işlətmir")
        self.assertEqual([c[0] for c in calls], ["b-flash", "a-flash", "gemma-4-31b-it", "gemma-4-26b-a4b-it"])
        got, calls, _ = self.run_ask(hech, lite=True, env={"GEMINI_API_KEY_2": "k2"})
        self.assertEqual(got, "[]")
        self.assertEqual([c[0] for c in calls if "lite" in c[0]], ["new-flash-lite"])
        self.assertEqual([c[1] for c in calls if "lite" in c[0]], ["k1"], "X üçün açar 2-də lite yoxdur")
        self.assertLess(max(i for i, c in enumerate(calls) if c[0].startswith("gemma")), [c[0] for c in calls].index("new-flash-lite"), "lite Gemma-dan sonra")

    def test_image_requests_skip_gemma(self):
        got, calls, _ = self.run_ask(lambda m, k: "[]" if "lite" in m else None, lite=True, images=[("1", b"\xff\xd8a")])
        self.assertEqual(got, "[]")
        self.assertEqual([c[0] for c in calls], ["b-flash", "a-flash", "new-flash-lite"], "şəkilli sorğu: flash → lite")

    def test_a_full_lite_share_leaves_lite_to_video(self):
        f = defter(m={"X yazıçısı (lite)": 100})
        got, calls, out = self.run_ask(lambda m, k: "[]" if "lite" in m else None, lite=True, env={"GEMINI_SAY_FAYL": f}, gemma_list=())
        self.assertEqual(got, "")
        self.assertFalse([c for c in calls if "lite" in c[0]], "pay dolub: lite sorğusu yoxdur")
        self.assertIn("Lite: pay qapısı bağlıdır — X yazıçısının bu gün 100 lite sorğusu", out)

    def test_lite_use_is_counted_under_its_own_purpose(self):
        f = defter()
        self.run_ask(lambda m, k: "[]" if "lite" in m else None, lite=True, env={"GEMINI_SAY_FAYL": f}, gemma_list=())
        self.run_ask(lambda m, k: "[]" if m.startswith("gemma") else None, env={"GEMINI_SAY_FAYL": f})
        d = json.loads(pathlib.Path(f).read_text(encoding="utf-8"))
        self.assertEqual(d["m"], {"X yazıçısı (lite)": 1, "X yazıçısı": 1})
        self.assertEqual(d["n"], {"new-flash-lite": 1, "gemma-4-31b-it": 1})

    def test_gemma_gets_a_time_budget(self):
        saat = iter([0, 0, 0])   # başlanğıc, birinci Gemma-nın başlanğıcı, onun yoxlaması; sonra 300 s keçib
        with mock.patch.object(xy.time, "monotonic", lambda: next(saat, 300)):
            got, calls, _ = self.run_ask(lambda m, k: None)
        self.assertEqual(got, "")
        self.assertEqual([c[0] for c in calls if c[0].startswith("gemma")], ["gemma-4-31b-it"], "büdcə bitəndən sonra ikinci Gemma soruşulmur")

    def test_the_workflow_seeds_the_ledger_from_the_video_cache_and_sends_only_this_runs_increase(self):
        wf = (ROOT / ".github" / "workflows" / "x-yazici.yml").read_text(encoding="utf-8")
        i = wf.index("- name: Gemini dəftəri (canlı, yalnız oxu)")
        self.assertLess(i, wf.index("      - name: Yaz\n"))
        blok = wf[i:wf.index("      - name: Yaz\n")]
        self.assertIn("uses: actions/cache/restore@", blok)
        self.assertIn("restore-keys: sosial-video-", blok)
        self.assertNotIn("actions/cache/save", wf, "video keşinə yazılmır")
        self.assertIn('cp .sosial-video/gemini.json "$RUNNER_TEMP/gemini-say/baza.json"', blok)
        self.assertIn('defter-ferq "$RUNNER_TEMP/gemini-say/gemini.json" video-durum/ferq.json "$RUNNER_TEMP/gemini-say/baza.json"', wf)


if __name__ == "__main__":
    unittest.main()
