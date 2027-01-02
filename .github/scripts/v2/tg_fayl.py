"""Açıq Telegram kanalındakı bir postun videosunu botun öz girişi ilə yazır.

İşə salınma: tg_fayl.py <kanal> <post nömrəsi> <hədəf fayl>. Açarlar yalnız mühitdən
oxunur, jurnala heç vaxt yazılmır. Giriş faylı işin müvəqqəti qovluğunda qalır.
tg_fayl.py --qebz <post nömrəsi> yalnız öz kanalımızdakı postu yoxlayır.
"""
import asyncio
import json
import os
import re
import shutil
import sys

LIMIT = 96_000_000
IRI_LIMIT = 320_000_000
KANAL = "sekkizulduz_az"


def yoxla(kanal, nomre):
    return bool(re.fullmatch(r"[A-Za-z][A-Za-z0-9_]{3,31}", kanal) and re.fullmatch(r"[1-9]\d{0,9}", nomre))


def giris(qebz=False):
    from telethon import TelegramClient
    return TelegramClient(os.environ["TELEGRAM_API_SESSIYA"], int(os.environ["TELEGRAM_API_ID"]),
                          os.environ["TELEGRAM_API_HASH"], receive_updates=False, flood_sleep_threshold=0,
                          connection_retries=0 if qebz else 1, request_retries=0 if qebz else 2)


def fayl_yoxla(fayl, hedef):
    # Qısa HD videonun 96 MB həddini keçməsi onu uzun film etmir.
    # Montaj və paralel işlər üçün diskin ehtiyatını saxla.
    n = fayl.size
    if type(n) is not int or n <= 0:
        return "fayl boşdur"
    if n <= LIMIT:
        return ""
    san = getattr(fayl, "duration", None)
    if n > IRI_LIMIT or type(san) not in (int, float) or not 0 < san <= 300:
        return "fayl böyükdür"
    if shutil.disk_usage(os.path.dirname(os.path.abspath(hedef))).free < 3_000_000_000 + n:
        return "diskdə yer çatmır"
    return ""


async def al(kanal, nomre, hedef):
    client = giris()
    token = os.environ["TELEGRAM_BOT_TOKEN"]
    await client.start(bot_token=token)
    try:
        bot = await client.get_me()
        if not bot or not bot.bot or str(bot.id) != token.partition(":")[0]:
            return {"sebeb": "Telegram botu uyğun gəlmir"}
        source = await client.get_entity(kanal)
        if not source.broadcast or (source.username or "").lower() != kanal.lower():
            return {"sebeb": "Telegram kanalı uyğun gəlmir"}
        post = await client.get_messages(source, ids=int(nomre))
        # İctimai elandakı kanal və post nömrəsi API nəticəsi ilə eyni olmalıdır.
        if (not post or post.id != int(nomre) or not post.post or post.fwd_from or
                getattr(post.peer_id, "channel_id", None) != source.id or not post.video or not post.date):
            return {"sebeb": "postda video yoxdur"}
        sebeb = fayl_yoxla(post.file, hedef)
        if sebeb:
            return {"sebeb": sebeb}
        yol = await client.download_media(post, file=hedef)
        if not yol or os.path.getsize(yol) != post.file.size:
            return {"sebeb": "fayl yarımçıqdır"}
        return {"ok": True, "bayt": post.file.size, "at": int(post.date.timestamp() * 1000)}
    finally:
        await client.disconnect()


async def qebz(nomre):
    client = giris(qebz=True)
    try:
        token = os.environ["TELEGRAM_BOT_TOKEN"]
        await client.start(bot_token=token)
        bot = await client.get_me()
        if not bot or not bot.bot or str(bot.id) != token.partition(":")[0]:
            return None
        kanal = await client.get_entity(KANAL)
        if not kanal.broadcast or (kanal.username or "").lower() != KANAL:
            return None
        post = await client.get_messages(kanal, ids=int(nomre))
        if (not post or post.id != int(nomre) or not post.post or post.fwd_from or
                getattr(post.peer_id, "channel_id", None) != kanal.id or not post.video or
                not post.date or not isinstance(post.message, str) or not post.message.strip()):
            return None
        return {"ok": True, "kanal": "@" + KANAL, "chat": "-100" + str(kanal.id),
                "id": str(post.id), "t": int(post.date.timestamp() * 1000),
                "text": post.message, "video": True, "fwd": False}
    finally:
        await client.disconnect()


async def qebz_vaxtla(nomre):
    return await asyncio.wait_for(qebz(nomre), timeout=4)


def main(argv):
    bax = (len(argv) == 2 and argv[0] == "--qebz" and
           re.fullmatch(r"[1-9][0-9]{0,9}", argv[1]) and int(argv[1]) <= 2147483647)
    if not bax and (len(argv) != 3 or not yoxla(argv[0], argv[1])):
        return {"sebeb": "post tanınmır"}
    try:
        return asyncio.run(qebz_vaxtla(argv[1]) if bax else al(*argv))
    except Exception as e:  # xətanın mətnində açar ola bilər: yalnız növü yazılır
        return {"sebeb": "Telegram: " + type(e).__name__, "gozle": int(getattr(e, "seconds", 0) or 0)}


if __name__ == "__main__":
    print(json.dumps(main(sys.argv[1:]), ensure_ascii=False))
