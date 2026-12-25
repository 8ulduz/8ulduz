"""Telegram faylının köməkçisi: yalnız kanal adı və post nömrəsi qəbul olunur, xətada açar yazılmır."""
import importlib.util
import json
from pathlib import Path
import sys
import types
import unittest
from unittest import mock

YOL = Path(__file__).resolve().parents[1] / ".github/scripts/v2/tg_fayl.py"
spec = importlib.util.spec_from_file_location("tg_fayl", YOL)
T = importlib.util.module_from_spec(spec)
spec.loader.exec_module(T)
ENV = {"TELEGRAM_API_SESSIYA": "x", "TELEGRAM_API_ID": "1", "TELEGRAM_API_HASH": "gizli-hash", "TELEGRAM_BOT_TOKEN": "gizli-token"}


class TgFayl(unittest.TestCase):
    def test_only_a_channel_name_and_a_post_number_are_accepted(self):
        for argv in ([], ["oxuaze", "12"], ["../a", "12", "f"], ["oxuaze", "0", "f"], ["oxuaze", "12;ls", "f"], ["https://t.me/a", "1", "f"]):
            self.assertEqual(T.main(argv), {"sebeb": "post tanınmır"}, argv)

    def test_an_error_names_only_its_kind_and_the_wait(self):
        class FloodWaitError(Exception):
            seconds = 90

        class Client:
            def __init__(self, *a, **k):
                pass

            async def start(self, bot_token):
                raise FloodWaitError("gizli-token gizli-hash")

        with mock.patch.dict(sys.modules, {"telethon": types.SimpleNamespace(TelegramClient=Client)}), mock.patch.dict("os.environ", ENV):
            out = T.main(["oxuaze", "12", "f"])
        self.assertEqual(out, {"sebeb": "Telegram: FloodWaitError", "gozle": 90})
        self.assertNotIn("gizli", json.dumps(out))


if __name__ == "__main__":
    unittest.main()
