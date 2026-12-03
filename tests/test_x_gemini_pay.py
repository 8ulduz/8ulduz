"""X yazıçısı və ortaq Gemini kvotası (2026-12-03 auditi, docs/proses-xeritesi.md boşluq 7; koordinator: «X yazıçısı lite modelə keçsin
və pay qapısına qoşulsun»). Yazıçı ortaq kvotanın ən böyük istehlakçısı idi: gündə ~72 iş flash-dan başlayırdı (flash-ın günlük payı 20,
video xətti də flash-dan başlayır), video xəttinin payını görmürdü. İndi lite əvvəldir və canlı dəftərə görə pay qapısından keçir."""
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


def defter(**d):
    f = pathlib.Path(tempfile.mkdtemp()) / "gemini.json"
    f.write_text(json.dumps({"gun": xy._kvota_gunu(), "n": {}, "m": {}, "bitib": {}, "limit": {}, **d}), encoding="utf-8")
    return str(f)


class GeminiPayTest(unittest.TestCase):
    def test_the_gate_keeps_80_percent_of_key_1_and_50_percent_of_key_2_for_video(self):
        order = ["gemini-3.5-flash-lite", "gemini-3.6-flash"]
        with mock.patch.dict(os.environ, {}, clear=False):
            os.environ.pop("GEMINI_API_KEY_2", None)
            os.environ.pop("X_PAY", None)
            self.assertEqual(xy.pay_acar(order, defter(n={"gemini-3.5-flash-lite": 399})), (1, ""))
            acar, sebeb = xy.pay_acar(order, defter(n={"gemini-3.5-flash-lite": 400}))
            self.assertIsNone(acar, "500-ün 80%-i: X yazıçısı dayanır, qalan video xəttinindir")
            self.assertIn("açar 1: kvota günündə 400 lite sorğusu (tutum ~500, X yazıçısı üçün hədd 80%)", sebeb)
            acar, _ = xy.pay_acar(order, defter(n={"gemini-3.5-flash-lite": 10}, bitib={"gemini-3.5-flash-lite": 1}))
            self.assertIsNone(acar, "günlük limiti bitən model limitinə bərabər sayılır")
            self.assertEqual(xy.pay_acar(order, defter(n={"gemini-3.6-flash": 20})), (1, ""), "flash sərfi lite payına sayılmır")
            os.environ["GEMINI_API_KEY_2"] = "k2"
            self.assertEqual(xy.pay_acar(order, defter(n={"gemini-3.5-flash-lite": 450, "gemini-3.5-flash-lite (açar 2)": 249})), (2, ""))
            acar, sebeb = xy.pay_acar(order, defter(n={"gemini-3.5-flash-lite": 450, "gemini-3.5-flash-lite (açar 2)": 250}))
            self.assertIsNone(acar)
            self.assertIn("açar 2: kvota günündə 250", sebeb)
            os.environ.pop("GEMINI_API_KEY_2", None)

    def test_no_ledger_an_old_day_or_the_switch_keep_the_gate_open(self):
        self.assertEqual(xy.pay_acar(["x-lite"], "/yoxdur.json"), (1, ""))
        old = pathlib.Path(defter(n={"gemini-3.5-flash-lite": 499}))
        d = json.loads(old.read_text(encoding="utf-8")); d["gun"] = "2000-01-01"; old.write_text(json.dumps(d), encoding="utf-8")
        self.assertEqual(xy.pay_acar(["gemini-3.5-flash-lite"], str(old)), (1, ""), "köhnə kvota günü: sayğac yenidir")
        with mock.patch.dict(os.environ, {"X_PAY": "0"}):
            self.assertEqual(xy.pay_acar(["gemini-3.5-flash-lite"], defter(n={"gemini-3.5-flash-lite": 499})), (1, ""))

    def fake(self, calls, ok_lite=True):
        def urlopen(req, timeout=None):
            model = req.full_url.rsplit("/", 1)[-1].split(":")[0]
            calls.append((model, req.headers.get("X-goog-api-key")))
            if "lite" in model and ok_lite:
                return io.BytesIO(json.dumps({"candidates": [{"content": {"parts": [{"text": "[]"}]}}]}).encode("utf-8"))
            raise xy.urllib.error.HTTPError(req.full_url, 429, "x", {}, io.BytesIO(b'{"error":{"message":"You exceeded your current quota"}}'))
        return urlopen

    def models(self, key, lite=False):
        return ["new-flash-lite"] if lite else ["b-flash", "a-flash"]

    def test_lite_goes_first_and_flash_stays_as_the_reserve(self):
        calls = []
        with mock.patch.object(xy, "_safe_models", self.models), mock.patch.object(xy, "GEMINI_MODEL", ""), mock.patch.object(xy, "X_LITE", True), \
             mock.patch.object(xy.urllib.request, "urlopen", self.fake(calls)), mock.patch.object(xy.time, "sleep"), mock.patch.dict(os.environ, {"GEMINI_SAY_FAYL": ""}):
            self.assertEqual(xy.ask_gemini("p", "k"), "[]")
            self.assertEqual([c[0] for c in calls], ["new-flash-lite"], "xəbər yazısı da lite ilə")
            calls.clear()
            with mock.patch.object(xy.urllib.request, "urlopen", self.fake(calls, ok_lite=False)):
                self.assertEqual(xy.ask_gemini("p", "k"), "")
            self.assertEqual([c[0] for c in calls], ["new-flash-lite", "b-flash", "a-flash"], "lite cavab verməsə flash ehtiyatdır")

    def test_a_full_share_means_no_gemini_call_at_all(self):
        calls = []
        f = defter(n={"new-flash-lite": 450})
        with mock.patch.object(xy, "_safe_models", self.models), mock.patch.object(xy, "GEMINI_MODEL", ""), mock.patch.object(xy, "X_LITE", True), \
             mock.patch.object(xy.urllib.request, "urlopen", self.fake(calls)), mock.patch.dict(os.environ, {"GEMINI_SAY_FAYL": f}):
            os.environ.pop("GEMINI_API_KEY_2", None)
            self.assertEqual(xy.ask_gemini("p", "k"), "")
        self.assertEqual(calls, [], "pay dolub: sorğu yoxdur, qısa videolar Gemini-siz gedir")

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
