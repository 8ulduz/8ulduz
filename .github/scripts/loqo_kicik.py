"""Kiçik hərfli loqo «8ulduz.az» (sahib, 2026-11-30: «kiçik yaxşıdır»): assets/logo.png-dəki ağ «8» emblemi (ulduz və yumruq,
dəyişmədən) + «ulduz» sarı (#F5A30A) + «.az» ağ, Roboto Black. «8» kiçik hərflərin yuxarı xəttinə («l», «d») qədər ölçülür, baza
xətti hərflərlə birdir. Fon şəffafdır (loqo tünd fonda durur).

Bir dəfə qurulur, fayl repodadır (assets/logo-kicik.png); işlər şəbəkədən və şriftdən asılı deyil. Yenidən qurmaq üçün (Ubuntu,
fonts-roboto-unhinted, Pillow):  python3 .github/scripts/loqo_kicik.py [çıxış.png]
"""
import glob
import sys

from PIL import Image, ImageDraw, ImageFont

SARI = (0xF5, 0xA3, 0x0A, 255)
AG = (255, 255, 255, 255)
HUNDUR = 212          # köhnə logo.png-nin hündürlüyü (933×212): video kodundakı ölçülər eyni qalır
PAY = 0.10            # yuxarı və aşağı boşluq (hündürlüyün payı) — köhnə loqoda hərflər hündürlüyün ~80%-i idi
ARA = 0.10            # «8» ilə «u» arası (hərflərin hündürlüyünə nisbətən)


def sriftYolu():
    for nümunə in ("/usr/share/fonts/**/Roboto-Black.ttf", "/usr/share/fonts/**/Roboto*Black*.ttf"):
        tap = sorted(glob.glob(nümunə, recursive=True))
        if tap:
            return tap[0]
    raise SystemExit("Roboto Black tapılmadı (apt install fonts-roboto-unhinted)")


def emblem(yol="assets/logo.png"):
    """logo.png-nin solundakı «8»: soldan ilk görünən sütundan ilk tam boş sütuna qədər, sonra görünən sahəyə kəsilir."""
    im = Image.open(yol).convert("RGBA")
    a = im.getchannel("A")
    w, h = im.size
    bos = [all(a.getpixel((x, y)) < 8 for y in range(h)) for x in range(w)]
    x0 = bos.index(False)
    x1 = next(x for x in range(x0, w) if bos[x])
    return im.crop((x0, 0, x1, h)).crop(im.crop((x0, 0, x1, h)).getbbox())


def qur(cixis="assets/logo-kicik.png"):
    e = emblem()
    ust = round(HUNDUR * PAY)
    hedef = HUNDUR - 2 * ust                     # «l»-in yuxarısından baza xəttinə qədər
    sr = sriftYolu()
    # Şriftin ölçüsü: «l» hərfinin hündürlüyü hedef olsun.
    olcu = 200
    for _ in range(4):
        f = ImageFont.truetype(sr, olcu)
        l0, l1 = f.getbbox("l", anchor="ls")[1], f.getbbox("l", anchor="ls")[3]
        olcu = round(olcu * hedef / (l1 - l0))
    f = ImageFont.truetype(sr, olcu)
    eh = hedef
    ew = round(e.width * eh / e.height)
    e = e.resize((ew, eh), Image.LANCZOS)
    baza = ust + hedef
    x = 0
    ara = round(hedef * ARA)
    u0 = f.getbbox("ulduz", anchor="ls")[0]
    tx = ew + ara - u0
    w1 = f.getlength("ulduz")
    son = f.getbbox(".az", anchor="ls")[2]
    en = int(round(tx + w1 + son)) + 2
    im = Image.new("RGBA", (en, HUNDUR), (0, 0, 0, 0))
    im.alpha_composite(e, (x, baza - eh))
    d = ImageDraw.Draw(im)
    d.text((tx, baza), "ulduz", font=f, fill=SARI, anchor="ls")
    d.text((tx + w1, baza), ".az", font=f, fill=AG, anchor="ls")
    im = im.crop((0, 0, im.getbbox()[2] + 2, HUNDUR))
    im.save(cixis, optimize=True)
    print(f"{cixis}: {im.width}×{im.height}, şrift {sr} {olcu}px, «8» {ew}×{eh}, baza y={baza}")


if __name__ == "__main__":
    qur(*(sys.argv[1:2]))
