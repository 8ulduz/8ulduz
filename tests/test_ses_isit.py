"""Yeni AZ xəbərin səsi dərcdən sonra arxa planda isidilir; xəta xəbər dövrəsinə keçmir."""
import json
import pathlib
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
import importlib.util
spec = importlib.util.spec_from_file_location("ses_isit", ROOT / ".github" / "scripts" / "ses_isit.py")
isit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(isit)


class _Resp:
    def __init__(self):
        self._left = [b"ID3"]

    def read(self, n):
        return self._left.pop(0) if self._left else b""

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


class SesIsitTest(unittest.TestCase):
    def test_new_azerbaijani_story_is_requested_with_the_site_origin_and_a_failure_is_swallowed(self):
        calls = []

        def opener(req, timeout=0):
            calls.append((req.full_url, req.get_header("Origin"), req.get_header("User-agent"), timeout))
            if "pis" in req.full_url:
                raise TimeoutError("yavaş")
            return _Resp()

        with tempfile.TemporaryDirectory() as tmp:
            latest = pathlib.Path(tmp) / "latest.json"
            seen = pathlib.Path(tmp) / "seen.json"
            latest.write_text(json.dumps({"articles": [
                {"id": "a" * 16, "lang": "az", "sourceUrl": "https://apa.az/1", "title": "Bir", "source": "APA"},
                {"id": "b" * 16, "lang": "tr", "sourceUrl": "https://example.com/2", "title": "İki", "source": "TR"},
                {"id": "c" * 16, "lang": "az", "sourceUrl": "https://apa.az/pis", "title": "Üç", "source": "APA"},
            ]}), encoding="utf-8")
            self.assertEqual(isit.warm(str(latest), str(seen), opener), 1)
            self.assertEqual(len(calls), 2)
            self.assertTrue(all(
                origin == "https://8ulduz.az" and ua == isit.UA and timeout == isit.TIMEOUT
                for _, origin, ua, timeout in calls
            ))
            self.assertIn("dinle.v-z-muradov.workers.dev/ses?", calls[0][0])
            self.assertNotIn("Python-urllib", isit.UA)
            # Uğursuz sorğu növbəti dövrədə yenidən gedir; uğurlu xəbər təkrarlanmır.
            self.assertEqual(isit.warm(str(latest), str(seen), opener), 0)
            self.assertEqual(len(calls), 3)
            self.assertIn("pis", calls[2][0])

    def test_pipeline_starts_the_warm_up_without_waiting(self):
        sh = (ROOT / ".github" / "scripts" / "pipeline.sh").read_text(encoding="utf-8")
        self.assertIn('ses_isit.py" "$WORK/data/latest.json" "$STATE/ses-isit.json" >/dev/null 2>&1 &', sh)
        # CUR boş qovluqdur; copy_code yalnız CODE_FILES-i köçürür. Siyahıda yoxdursa isidici heç vaxt işləmir.
        listed = " ".join(line for line in sh.splitlines() if line.startswith("CODE_FILES="))
        self.assertIn(".github/scripts/ses_isit.py", listed)
