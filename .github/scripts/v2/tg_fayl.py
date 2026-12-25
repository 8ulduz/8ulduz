"""Açıq Telegram kanalındakı bir postun videosunu botun öz girişi ilə yazır.

İşə salınma: tg_fayl.py <kanal> <post nömrəsi> <hədəf fayl>. Açarlar yalnız mühitdən
oxunur, jurnala heç vaxt yazılmır. Giriş faylı işin müvəqqəti qovluğunda qalır.
"""
import asyncio
import json
import os
import re
import sys

LIMIT = 96_000_000


def yoxla(kanal, nomre):
    return bool(re.fullmatch(r"[A-Za-z][A-Za-z0-9_]{3,31}", kanal) and re.fullmatch(r"[1-9]\d{0,9}", nomre))


async def al(kanal, nomre, hedef):
    from telethon import TelegramClient
    client = TelegramClient(os.environ["TELEGRAM_API_SESSIYA"], int(os.environ["TELEGRAM_API_ID"]),
                            os.environ["TELEGRAM_API_HASH"], receive_updates=False, flood_sleep_threshold=0,
                            connection_retries=1, request_retries=2)
    await client.start(bot_token=os.environ["TELEGRAM_BOT_TOKEN"])
    try:
        post = await client.get_messages(kanal, ids=int(nomre))
        # Başqa kanaldan yönləndirilən video bu redaksiyanın deyil.
        if not post or post.fwd_from or not post.video:
            return {"sebeb": "postda video yoxdur"}
        if (post.file.size or 0) > LIMIT:
            return {"sebeb": "fayl böyükdür"}
        yol = await client.download_media(post, file=hedef)
        if not yol or os.path.getsize(yol) != post.file.size:
            return {"sebeb": "fayl yarımçıqdır"}
        return {"ok": True, "bayt": post.file.size, "at": int(post.date.timestamp() * 1000)}
    finally:
        await client.disconnect()


def main(argv):
    if len(argv) != 3 or not yoxla(argv[0], argv[1]):
        return {"sebeb": "post tanınmır"}
    try:
        return asyncio.run(al(*argv))
    except Exception as e:  # xətanın mətnində açar ola bilər: yalnız növü yazılır
        return {"sebeb": "Telegram: " + type(e).__name__, "gozle": int(getattr(e, "seconds", 0) or 0)}


if __name__ == "__main__":
    print(json.dumps(main(sys.argv[1:]), ensure_ascii=False))
