"""Çəkiliş hazırlayıcısının yerli MediaPipe mühiti üçün sınaqlar."""
import importlib.util
import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / ".github" / "scripts"))


@unittest.skipUnless(importlib.util.find_spec("mediapipe"), "Çəkiliş üçün MediaPipe lazımdır")
class ShotTest(unittest.TestCase):
    @staticmethod
    def build(sizes, desk):
        import cekilis as c
        frames = [([100., 170., size, 0., 0.], (i % 4)*.04, .42,
                   c.np.full((64, 96, 3), size, c.np.uint8)) for i, size in enumerate(sizes)]
        with tempfile.TemporaryDirectory() as tmp:
            target = pathlib.Path(tmp)
            tracks, split = c.bank(frames, target, desk)
            return tracks, split, c.cv2.imread(str(target/"ses.webp"))

    def test_two_shots_keep_separate_lips_and_position(self):
        tracks, split, atlas = self.build([60]*8 + [94]*8, True)
        self.assertTrue(60 < split < 94)
        self.assertEqual([tracks[i][2] for i in (7, 8)], [60, 94])
        self.assertEqual(atlas.shape[:2], (384, 480))
        self.assertLess(atlas[:192].mean(), split)
        self.assertGreater(atlas[192:].mean(), split)

    def test_single_shot_and_existing_profile(self):
        for desk in (False, True):
            tracks, split, atlas = self.build([51, 52, 53, 54]*3, desk)
            self.assertEqual(len(tracks), 12)
            self.assertIsNone(split)
            self.assertEqual(atlas.shape[:2], (192, 480))


if __name__ == "__main__":
    unittest.main()
