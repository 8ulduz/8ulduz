"""Qəbz sorğusu yalnız öz kanalımızın orijinal videosunu oxuyur."""
import importlib.util
import os
from datetime import datetime, timezone
from pathlib import Path
import sys
import unittest
from types import SimpleNamespace as Obj
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("tg_qebz", Path(__file__).resolve().parents[1] / ".github/scripts/v2/tg_fayl.py")
tg = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tg)
env = {"TELEGRAM_API_SESSIYA": "test", "TELEGRAM_API_ID": "1", "TELEGRAM_API_HASH": "gizli",
       "TELEGRAM_BOT_TOKEN": "456:test"}


class Qebz(unittest.TestCase):
    def setUp(self):
        self.bot = Obj(id=456, bot=True)
        self.kanal = Obj(id=7777777, broadcast=True, username="sekkizulduz_az")
        self.post = Obj(id=789, peer_id=Obj(channel_id=7777777), post=True, video=True, fwd_from=None,
                        date=datetime(2026, 12, 31, 7, 30, tzinfo=timezone.utc), message="Başlıq\n\nTam izah")
        self.isler = []
        test = self

        class Client:
            def __init__(self, *args, **kw):
                test.isler.append(("giriş", args[0], kw["receive_updates"]))

            async def start(self, bot_token):
                test.assertEqual(bot_token, env["TELEGRAM_BOT_TOKEN"])

            async def get_me(self):
                return test.bot

            async def get_entity(self, username):
                test.isler.append(("kanal", username))
                return test.kanal

            async def get_messages(self, entity, ids):
                test.isler.append(("post", entity.id, ids))
                return test.post

            async def disconnect(self):
                test.isler.append("bağlandı")

        self.client = Client

    def sor(self, *a):
        with patch.dict(sys.modules, {"telethon": Obj(TelegramClient=self.client)}), patch.dict(os.environ, env):
            return tg.main(["--qebz", *a])

    def test_only_a_single_message_without_download_or_updates(self):
        r = self.sor("789")
        self.assertEqual(self.isler, [("giriş", "test", False), ("kanal", "sekkizulduz_az"),
                                      ("post", 7777777, 789), "bağlandı"])
        self.assertEqual(r, {"id": "789", "ok": True, "kanal": "@sekkizulduz_az", "chat": "-1007777777",
                             "text": self.post.message, "t": int(self.post.date.timestamp()*1000),
                             "video": True, "fwd": False})

    def test_no_dynamic_channel_or_untrusted_id(self):
        for arg in [("0",), ("01",), ("1٢",), ("1;ls",), ("2147483648",), ("yad", "789"), ("789", "fayl")]:
            self.assertEqual(self.sor(*arg), {"sebeb": "post tanınmır"})
        self.assertEqual(self.isler, [])

    def test_no_fallback_for_other_accounts_mismatches_or_forwarded_posts(self):
        for obj, key, value in [(self.bot, "id", 987), (self.bot, "bot", False), (self.kanal, "broadcast", False),
                                (self.kanal, "username", "yad"), (self.post, "post", False), (self.post, "id", 999),
                                (self.post, "video", None), (self.post, "fwd_from", True), (self.post, "message", " "),
                                (self.post, "date", None), (self.post.peer_id, "channel_id", 99)]:
            with patch.object(obj, key, value):
                self.assertIsNone(self.sor("789"), key)
                self.assertEqual(self.isler[-1], "bağlandı")


class TgMenbe(unittest.TestCase):
    def test_only_download_the_original_public_channel_post(self):
        import tempfile
        import asyncio
        bot = Obj(bot=True, id=456)
        source = Obj(id=55, broadcast=True, username="oxuaze")
        msg = Obj(id=123, post=True, fwd_from=None, peer_id=Obj(channel_id=55),
                  video=True, date=datetime.now(timezone.utc), file=Obj(size=3))
        calls = []

        class Client:
            async def start(self, bot_token):
                pass

            async def get_me(self):
                return bot

            async def get_entity(self, name):
                return source

            async def get_messages(self, channel, ids):
                return msg

            async def download_media(self, post, file):
                calls.append(post.id)
                Path(file).write_bytes(b"123")
                return file

            async def disconnect(self):
                pass

        with tempfile.TemporaryDirectory() as d, patch.object(tg, "giris", return_value=Client()), patch.dict(os.environ, env):
            def read():
                return asyncio.run(tg.al("oxuaze", "123", str(Path(d) / "video.mp4")))
            self.assertTrue(read()["ok"])
            for obj, name, val in [(bot, "id", 890), (source, "username", "yad"), (source, "broadcast", False),
                                   (msg, "id", 124), (msg, "fwd_from", True), (msg.peer_id, "channel_id", 56)]:
                with patch.object(obj, name, val):
                    self.assertFalse(read().get("ok"))
            self.assertEqual(calls, [123])


if __name__ == "__main__":
    unittest.main()
