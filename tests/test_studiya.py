import pathlib
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / ".github" / "scripts"))
import studiya


class StudioVoiceTest(unittest.TestCase):
    def test_second_sentence_does_not_fit(self):
        with patch.object(studiya.az_text, "phrases", lambda s: [(s, .2)]), \
                patch.object(studiya.subprocess, "run") as encoder:
            encoder.return_value.stdout = b"mp3"
            # 100 samples/second, 22 seconds each.
            result = studiya.record(["Bir.", "İki."], 100, lambda s: (bytes(4400), [(7, "i")]))
            self.assertEqual(result["cues"], [[0, "Bir."]])
            self.assertEqual(result["lips"], [[70, "i"]])
            self.assertEqual(len(encoder.call_args.kwargs["input"]), 4440)

    def test_no_cut_in_first_sentence(self):
        with patch.object(studiya.az_text, "phrases", lambda s: [(s, .2)]):
            self.assertIsNone(studiya.record(["Uzun."], 100, lambda s: (bytes(8000), [])))


if __name__ == "__main__":
    unittest.main()
