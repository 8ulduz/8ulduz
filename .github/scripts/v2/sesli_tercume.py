"""Xarici nitqin yoxlanmış tərcüməsini orijinal səslə qarışdır."""
import asyncio
import json
from pathlib import Path
import re
import subprocess
import sys
import wave

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "ses-server"))
from az_text import for_voice

SR = 48000
ASAGI = "az-AZ-BabekNeural"
YUXARI = "az-AZ-BanuNeural"


def oxu(args, data=None):
    return subprocess.run(["ffmpeg", "-nostdin", "-v", "error", *args, "-ar", str(SR),
                           "-f", "f32le", "-"], input=data, capture_output=True,
                          check=True, timeout=12).stdout


def ton(audio):
    # Müxtəlif registrlər üçün iki standart səs. Tək pik və küy seçim etmir.
    a = audio[::6].mean(axis=1)
    hz = []
    for i in range(0, len(a)-400, max(240, len(a)//75)):
        x = a[i:i+400] - a[i:i+400].mean()
        if np.mean(x*x) < 1e-6:
            continue
        r = np.correlate(x, x, "full")[399:]
        k = np.argmax(r[24:101])+24
        if r[k] > .48*r[0]:
            hz.append(8000/k)
    return float(np.median(hz)) if len(hz) >= 5 else None


def frazalar(audio, cues):
    out = []
    voice = ASAGI
    cavab = False
    sesler, tonlar = {}, {}
    for c in cues:
        b, s, m = c["b"], c["s"], c["m"].strip()
        if not (0 <= b < s <= len(audio)/SR+.05 and m) or (out and b < out[-1]["b"]):
            raise ValueError("vaxt")
        f = ton(audio[round(b*SR):round(s*SR)])
        p = out[-1] if out else None
        # Bir cümlənin içində tək vurğunun tonu dəyişməsi diktoru dəyişməsin.
        davam = p and b-p["s"] <= .38 and not re.search(r'[.!?…][»”"]?$', p["m"])
        kim = c.get("danisan")
        ferqli = bool(p and kim and p.get("danisan") and kim != p["danisan"])
        if kim and kim in sesler:
            voice = sesler[kim]
        elif kim and c.get("registr") in ("aşağı", "yuxarı"):
            voice = ASAGI if c["registr"] == "aşağı" else YUXARI
        elif f and (not davam or f < 135 or f > 213) and (f < 158 or f > 182):
            voice = ASAGI if f < 158 else YUXARI
        # Sualdan cavaba keçəndə eyni registrli iki danışanı da
        # fərqləndir. Cümlənin içində səsi və tempi dəyişmə.
        if kim:
            if kim not in sesler:
                tonlar[kim] = -14 if voice in sesler.values() else 0
                sesler[kim] = voice
        kecid = bool(p and (ferqli or voice != p["voice"] or
                      (b-p["s"] >= .25 and re.search(r'[?؟？][»”"]?$', p["m"]))))
        if kecid:
            cavab = voice == p["voice"] and not cavab
        # Eyni replikanı bölən qısa pauzalarda intonasiya pozulmasın.
        if (p and not ferqli and voice == p["voice"] and b-p["s"] <= .38 and s-p["b"] <= 13
                and (davam or (kim and kim == p.get("danisan") and p["s"]-p["b"] <= 1)
                     or (b-p["s"] <= .18 and len(p["m"]) < 55
                               and not re.search(r'[?!][»”"]?$', p["m"])))):
            p["m"] += " " + m
            p["s"] = max(p["s"], s)
        else:
            out.append(dict(b=b, s=s, m=m, voice=voice, cavab=cavab, kecid=kecid, danisan=kim, ferq=tonlar.get(kim, 0)))
    return out


def ses_tonu(g):
    # Qadın və kişi səsinin başlanğıc tonları fərqlidir. Cavabda
    # ton bir qədər enir. Kişi səsini yalnız sualda daha yuxarı qaldır.
    if g["voice"] == YUXARI:
        return 2 if g.get("cavab") else 10
    return 24 if re.search(r'[?؟？][»”"]?$', g["m"].strip()) else 6


async def sintez(groups):
    import edge_tts
    limit = asyncio.Semaphore(3)

    async def bir(g):
        text = for_voice(g["m"])
        async with limit:
            for attempt in range(2):
                try:
                    buf = bytearray()
                    words = []
                    # Sürətli nitqdə əvvəl səs mühərrikinin təbii tempini seç.
                    # Sözlərin arasından audio çıxarılmır.
                    rate = min(8, max(0, round(100*(len(text.split())/(g["s"]-g["b"])/2.55-1))))
                    pitch = ses_tonu(g) + g.get("ferq", 0)
                    tts = edge_tts.Communicate(text, g["voice"], boundary="WordBoundary",
                                               pitch=f"{pitch:+d}Hz",
                                               rate=f"+{rate}%", connect_timeout=4, receive_timeout=7)
                    async for part in tts.stream():
                        if part["type"] == "audio":
                            buf.extend(part["data"])
                        elif part["type"] == "WordBoundary":
                            words.append(part)
                    # Kəsik şəbəkə cavabını tam oxunuş hesab etmə.
                    if not words or len(words) < sum(bool(re.search(r"\w", w)) for w in text.split()):
                        raise ValueError("söz")
                    x = np.frombuffer(oxu(["-i", "-", "-ac", "1"], buf), "<f4")
                    end = (words[-1]["offset"] + words[-1]["duration"])/1e7
                    if len(x)/SR < end-.05:
                        raise ValueError("son")
                    active = np.flatnonzero(np.abs(x) > .002)
                    return x[max(0, active[0]-2400):active[-1]+4800]
                except Exception:
                    if attempt:
                        raise
                    await asyncio.sleep(.3)
    return await asyncio.gather(*(bir(g) for g in groups))


def plan(groups, tracks, duration):
    if not groups or len(groups) != len(tracks):
        raise ValueError("natamam")
    # Son replikadan geriyə hesabla. İlk fasilə növbəti cümlənin
    # normal sürətlə oxuna biləcəyi vaxtı əlindən almasın.
    ends = [duration-.04]*len(groups)
    for i in reversed(range(len(groups))):
        # Son nitqdən sonra kadr davam edirsə, yalnız lazım gələn
        # qədər sükutdan istifadə et. Növbəti danışanın üstünə keçmə.
        extra = 1.15 if i == len(groups)-1 else .65
        ends[i] = min(ends[i], groups[i]["s"]+extra)
        x = tracks[i]
        if len(x) < .08*SR or not np.isfinite(x).all() or np.max(np.abs(x)) < .005:
            raise ValueError("səs")
        if len(x)/SR > (ends[i]-groups[i]["b"])*1.22:
            raise ValueError("vaxt")
        if i:
            start = max(groups[i]["b"], ends[i]-len(x)/SR)
            ends[i-1] = min(start-.055, groups[i]["b"]+.4)
    out = []
    free = 0
    for i, (g, x) in enumerate(zip(groups, tracks)):
        length = len(x)/SR
        stop = min(ends[i], max(g["s"]+.65, g["b"]+length+.04))
        # İlk söz orijinalda eşidilsin. Vaxt dardırsa əvvəl gecikməni azalt.
        # Uzun müsahibənin girişində əvvəl orijinal eşidilir. Buna görə
        # nitqi sürətləndirmə və gecikməni növbəti cümləyə daşıma.
        first = i == 0 or g.get("kecid") or g["b"]-groups[i-1]["s"] > .65
        lead = min(2.8, .48 + .18*max(0, g["s"]-g["b"]-3)) if first else .14
        if g.get("kecid"):
            lead = min(1.1, lead)
        at = max(free, g["b"] + min(lead, max(0, stop-g["b"]-length)))
        room = stop-at
        if room <= 0 or at-g["b"] > max(.55, lead+.001) or length > room*1.22:
            raise ValueError("vaxt")
        if length > room:
            tempo = min(1.22, length/max(.01, room-.035))
            x = np.frombuffer(oxu(["-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-",
                                   "-af", f"atempo={tempo}"], x.tobytes()), "<f4")
        if len(x) < .08*SR or len(x)/SR > room+.025 or not np.isfinite(x).all() or np.max(np.abs(x)) < .005:
            raise ValueError("səs")
        out.append((round(at*SR), x))
        free = at + len(x)/SR + .055
    return out


def qarisdir(audio, pieces):
    # Orijinal stereo qalır. Keçiddə səsi tədricən azaldıb pauzada geri qaytar.
    gain = np.ones(len(audio), dtype=np.float32)
    last = None
    for i, x in pieces:
        j = i+len(x)
        if j > len(audio):
            raise ValueError("son")
        a, b = max(0, i-int(.12*SR)), min(len(audio), j+int(.32*SR))
        # Yüksək fon diktorun sözlərini basdırmasın. Adi orijinal
        # danışığı isə tam eşidilməz dərəcədə zəiflətmə.
        bed = min(.18, .024/max(.001, np.sqrt(np.mean(audio[i:j]**2))))
        gain[a:i] = np.minimum(gain[a:i], np.linspace(1, bed, i-a))
        # Qısa nəfəs fasilələrində fon səsi birdən qalxıb-enməsin.
        if last is not None and i-last < .5*SR:
            gain[last:i] = np.linspace(gain[last-1], bed, i-last)
        last = j
        gain[i:j] = bed
        gain[j:b] = np.minimum(gain[j:b], np.linspace(bed, 1, b-j))
    audio *= gain[:, None]
    for i, x in pieces:
        # Tək ucadan tələffüz edilən heca bütün cümləni zəiflətməsin.
        # Yumşaq sıxma yalnız yüksələn piklərə toxunur.
        x = x * (.125/np.sqrt(np.mean(x*x)))
        x = np.sign(x) * np.where(np.abs(x) <= .42, np.abs(x),
                                  .42 + .35*np.tanh((np.abs(x)-.42)/.35))
        audio[i:i+len(x)] += x[:, None]
    return audio


def hazirla(file, out, cues, duration):
    if not (0 < duration <= 180 and 0 < len(cues) <= 120):
        raise ValueError("müddət")
    data = oxu(["-i", file, "-map", "0:a:0", "-t", str(duration), "-af",
                "aresample=48000:first_pts=0", "-ac", "2"])
    audio = np.frombuffer(data, "<f4").reshape(-1, 2).copy()
    groups = frazalar(audio, cues)
    tracks = asyncio.run(asyncio.wait_for(sintez(groups), timeout=23))
    pieces = plan(groups, tracks, min(duration, len(audio)/SR))
    mix = qarisdir(audio, pieces)
    with wave.open(out, "wb") as wav:
        wav.setparams((2, 2, SR, 0, "NONE", ""))
        wav.writeframes((np.clip(mix, -1, 1)*32767).astype("<i2").tobytes())
    return len(pieces)


if __name__ == "__main__":
    try:
        print(hazirla(sys.argv[1], sys.argv[2], **json.load(sys.stdin)))
    except Exception as e:
        print(str(e) if type(e) is ValueError and str(e) in {"səs", "vaxt", "son", "söz"} else "sintez")
        sys.exit(1)
