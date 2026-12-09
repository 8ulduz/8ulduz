#!/usr/bin/env python3
"""Videonun səs qrupu və oxunuş sınağının qolu (sahib, 2026-11-29; docs/sosial-video.md «Oxunuş qaydası və sınaq»).

Qrup mənbə videosunun öz səsinə görədir:
  1  azərbaycanca danışıq var      -> diktor yoxdur: orijinal səs + altda başlıq (şərh paylaşım mətnində)
  2  xarici dildə danışıq          -> sınaq: «oxunus» (azərbaycanca diktor) ↔ «altyazi» (orijinal səs + azərbaycanca yazı)
  3  danışıq yoxdur (qəza, kamera) -> sınaq: «oxunus» ↔ «orijinal» (hadisənin öz səsi + yazı)
  4  hava, tıxac, valyuta; görüntüsüz video -> oxunuş qalır

Sınaq qolu xəbərin nömrəsinin cütlüyü ilə seçilir (sha1 % 2): növbə ilə, keş itsə də eyni xəbər eyni qolu alır.
Ölçü: ffprobe (səs axını), ffmpeg volumedetect (orta səviyyə), faster-whisper «base» (ilk 60 s — OLCU_PENCERE_S: dil, ehtimal, nitqin uzunluğu; VAD).
Pulsuzdur, GitHub Actions-da işləyir. Alınmasa xeber.json dəyişmir — video əvvəlki kimi oxunuşla gedir.

İşlədilmə: python3 video_qrup.py <qovluq>/xeber.json
Söndürmək: VIDEO_SES_QRUP=0 (hamısı oxunuşla), VIDEO_SINAQ=0 (2 və 3 oxunuşla, 1 orijinal səslə).
"""
import hashlib
import json
import os
import re
import subprocess
import sys

# Ölçü pəncərəsi (2026-12-09, tomek525: polyakca danışıq 38–45 s-də idi, ölçü ilk 30 s-ə baxırdı → «0.0 s nitq», altyazı yazılmadı):
# klipin göstərilən hissəsi qədər (KLIP_PENCERE_S 59 s, SOZ_PENCERE_S 60 s ilə eyni).
OLCU_PENCERE_S = int(os.environ.get("QRUP_PENCERE_S") or 60)
NITQ_MIN_S = 2.5      # bundan az danışıq — «danışıq yoxdur» (bir-iki söz, qışqırıq)
SOZ_MIN = 4
SESSIZ_DB = -50.0     # orta səviyyə bundan aşağıdırsa səs yoxdur sayılır
DIL_P_MIN = 0.7       # dil bu əminlikdən azdırsa danışıq yoxdur (musiqi): 2026-11-29 sınağında rəqs videosu «pt 0.52», 3 s uydurma mətn
TR_HEDD = 0.85        # azərbaycan saytının videosunda «tr» bundan az əminliklə — azərbaycanca sayılır (Whisper az↔tr qarışdırır)
YERLI = ("xeber", "kanal", "")   # mənbəsi azərbaycan saytı olan növlər
# Güclü danışıq (koordinator, 2026-11-30; iş 46350760548): Mareskanın ingiliscə mətbuat konfransı — 9,1 s klipdə 7,8 s nitq, 25 söz, amma
# Whisper «en 0.37» dedi və video «danışıq yoxdur» sayılıb tərcüməsiz getdi. Nitq uzun və sözlü olanda (klipin ən azı GUCLU_PAY-ı) dilin
# əminliyi aşağı olsa da bu danışıqdır; dil az/tr deyilsə — xarici (qrup 2). Musiqi süzgəci (3 s, 6 söz uydurma mətn) bu həddə çatmır.
GUCLU_NITQ_S = 4.0
GUCLU_SOZ = 12
GUCLU_PAY = 0.4
# İkinci rəy (koordinator, 2026-11-30; iş 46401015253): «base» Qafqazinfo-nun Qaraheybət klipində azərbaycanca danışığı «fa 0.16» eşitdi
# (fars hərfləri ilə uydurma mətn), güclü nitq qaydası onu xarici saydı. Eyni klipdə large-v3-turbo: az 0.57 + tr 0.19, mətn azərbaycanca
# («Biz indi gedirik… Mənlə fəqh eləsin hamısı»). 2026-11-29/30-un 37 klipində turbo hər dəfə düzgün dil verdi (Kürdəmir: base «en 0.51,
# 40 söz» — səs-küyə uydurma «yeah, come on»; turbo 4 söz). Ona görə base əmin deyilsə (danışıq var, əminlik DIL_P_MIN-dən aşağı) qərar
# turbonun ölçüsü ilə verilir. Turbo geri dinləmənin modelidir (dil_oxu.py, iş axınının keşində): yeni yükləmə yoxdur.
IKINCI_MODEL = "large-v3-turbo"
# Mahnı danışıq deyil (koordinator, 2026-12-01; iş 46636330200 — Mayami polisi, X: fon musiqisi «Bad boys» 29,7 s «nitq», cəmi 14 söz,
# turbo «en 0.73» dedi, qrup 2 oldu, tərcümə yox idi (seçimdə Whisper 0 söz eşitmişdi: video_yazi.py uydurma süzgəci 8 hissəni atdı) —
# video hazırlanmadı). Qrup 2 (xarici danışıq) qərarı seçimin süzgəci ilə ölçülən etibarlı nitqə baxır (video_yazi.temiz: nitq olmama
# ehtimalı > 0,6, orta log-ehtimal < −1, sıxılma > 2,4 olan hissə atılır) — seçim və montaj eyni qərarı verir. Etibarlı nitq azdırsa və ya
# söz sıxlığı danışıqdan xeyli azdırsa (mahnı: VAD musiqinin hamısını «nitq» sayır, sözlər seyrəkdir; danışıq ~2–3 söz/s) — qrup 3
# (orijinal səs, tərcümə tələb olunmur; mahnının sözləri altyazı ilə tərcümə olunmur). Qrup 1 (azərbaycanca) qərarı dəyişmir.
SIXLIQ_MIN = 1.0      # söz/saniyə (nitq vaxtına görə)
MAHNI_NITQ_S = 5.0    # sıxlıq qaydası bu qədər «nitq»dən sonra


def paritet(xid):
    return int(hashlib.sha1(str(xid).encode("utf-8")).hexdigest(), 16) % 2


def _eminlik(olcu):
    """Dilin əminliyi; az və tr Whisper-də bir-birinə qarışır, ona görə bu cütlükdə ehtimallar toplanır."""
    p = olcu.get("dil_p") or 0
    if olcu.get("dil") in ("az", "tr"):
        p = max(p, (olcu.get("az_p") or 0) + (olcu.get("tr_p") or 0))
    return p


def _guclu_xarici(olcu, tur=""):
    """Əminlik həddindən aşağı, amma uzun və sözlü nitq, dil az deyil. «tr» yalnız yerli saytda (az/tr qarışığı) istisnadır — dünya
    mənbəyinin türkcə danışığı xaricidir (iş 46355502721, A Haber: tr 0.47, 16,6 s, 22 söz «danışıq yoxdur» sayılmışdı)."""
    nitq, soz, dil = olcu.get("nitq_s") or 0, olcu.get("soz") or 0, olcu.get("dil") or ""
    if dil in ("az", "") or (dil == "tr" and tur in YERLI) or _eminlik(olcu) >= DIL_P_MIN or nitq < GUCLU_NITQ_S or soz < GUCLU_SOZ:
        return False
    dur = olcu.get("dur")
    return not dur or nitq / min(float(dur), 30.0) >= GUCLU_PAY


def ikinci_lazim(olcu):
    """Base-in dil ölçüsü əmin deyil, amma danışıq ola bilər — turbonun ikinci rəyi lazımdır."""
    if not olcu or not olcu.get("audio") or (olcu.get("db") is not None and olcu["db"] < SESSIZ_DB) or "dil" not in olcu:
        return False
    return (olcu.get("nitq_s") or 0) >= NITQ_MIN_S and (olcu.get("soz") or 0) >= SOZ_MIN and _eminlik(olcu) < DIL_P_MIN


def birlesdir(olcu, ikinci):
    """İkinci rəyin dil ölçüsü əsasdır; base-in ölçüsü «base» sahəsində qalır (jurnal və hesabat üçün)."""
    if not ikinci or "dil" not in ikinci:
        return olcu
    out = dict(olcu)
    out.update({k: ikinci[k] for k in ("dil", "dil_p", "az_p", "tr_p", "nitq_s", "soz", "e_nitq_s", "e_soz") if k in ikinci})
    out["base"] = {k: olcu.get(k) for k in ("dil", "dil_p", "az_p", "tr_p", "nitq_s", "soz")}
    out["model"] = IKINCI_MODEL
    return out


def mahni(olcu):
    """Xarici «danışıq» əslində mahnı/musiqidirsə səbəb, yoxsa "". e_* — seçimin süzgəcindən keçən (etibarlı) nitq; yoxdursa xam ölçü."""
    nitq, soz = olcu.get("nitq_s") or 0, olcu.get("soz") or 0
    if "e_nitq_s" in olcu:
        en, es = olcu.get("e_nitq_s") or 0, olcu.get("e_soz") or 0
        if en < NITQ_MIN_S or es < SOZ_MIN:
            return f"etibarlı nitq {en:.1f} s, {es} söz — Whisper-in hissələri uydurma süzgəcindən keçmədi (musiqi/mahnı)"
        nitq, soz = en, es
    if nitq >= MAHNI_NITQ_S and soz / nitq < SIXLIQ_MIN:
        return f"söz sıxlığı {soz / nitq:.1f}/s ({soz} söz, {nitq:.1f} s) — danışıq deyil, mahnı/musiqi"
    return ""


def qrup(x, olcu, env=None):
    """Təmiz qərar: x — xeber.json, olcu — {audio, db, dil, dil_p, nitq_s, soz} və ya None (ölçülmədi). Qaytarır ses_qrup lüğəti."""
    env = os.environ if env is None else env
    tur = str(x.get("tur") or "")
    xid = x.get("id") or ""
    if env.get("VIDEO_SES_QRUP") == "0":
        return {"grup": 4, "qol": "oxunus", "sebeb": "VIDEO_SES_QRUP=0"}
    if tur == "kino":
        # Kino (video-kino.cjs; koordinator, 2026-12-06): diktor yoxdur — filmin öz səsi, altyazı seçimdə yazılıb (xeber.json tercume).
        return {"grup": 1, "qol": "orijinal", "sebeb": "kino: filmin öz səsi, diktor yoxdur"}
    if tur == "hava" or x.get("xidmet"):
        return {"grup": 4, "qol": "oxunus", "sebeb": "xidmət videosu (hava, tıxac, valyuta)"}
    if not (x.get("menbeVideo") or {}).get("file"):
        return {"grup": 4, "qol": "oxunus", "sebeb": "görüntü mənbənin videosu deyil"}
    if olcu is None:
        return {"grup": 4, "qol": "oxunus", "sebeb": "səs ölçülmədi"}
    out = {k: olcu.get(k) for k in ("audio", "db", "dil", "dil_p", "nitq_s", "soz", "e_nitq_s", "e_soz", "az_p", "tr_p", "dur", "model", "base")}
    if not olcu.get("audio") or (olcu.get("db") is not None and olcu["db"] < SESSIZ_DB):
        grup, sebeb = 3, "səs yoxdur"
    elif _guclu_xarici(olcu, tur):
        grup, sebeb = 2, f"xarici dildə danışıq ({olcu.get('dil')} {olcu.get('dil_p') or 0:.2f}; {olcu.get('nitq_s') or 0:.1f} s nitq, {olcu.get('soz') or 0} söz — dil əminliyi aşağı, nitq güclü)"
    elif (olcu.get("nitq_s") or 0) >= NITQ_MIN_S and (olcu.get("soz") or 0) >= SOZ_MIN and _eminlik(olcu) >= DIL_P_MIN:
        dil = olcu.get("dil") or ""
        if dil == "az" or (dil == "tr" and tur in YERLI and (olcu.get("dil_p") or 0) < TR_HEDD):
            grup, sebeb = 1, f"azərbaycanca danışıq ({dil} {olcu.get('dil_p', 0):.2f})"
        else:
            grup, sebeb = 2, f"xarici dildə danışıq ({dil} {olcu.get('dil_p', 0):.2f})"
    else:
        grup, sebeb = 3, f"danışıq yoxdur ({olcu.get('nitq_s') or 0:.1f} s nitq)"
    m = mahni(olcu) if grup == 2 else ""
    if m:
        grup, sebeb = 3, f"danışıq yoxdur — {m}"
    if olcu.get("model"):
        b = olcu.get("base") or {}
        sebeb += f" — ikinci rəy {olcu['model']} (base: {b.get('dil')} {b.get('dil_p') or 0:.2f})"
    sinaq = env.get("VIDEO_SINAQ") != "0"
    par = paritet(xid)
    if grup == 1:
        qol = "orijinal"
    elif grup == 2:
        qol = ("oxunus", "altyazi")[par] if sinaq else "oxunus"
    else:
        qol = ("oxunus", "orijinal")[par] if sinaq else "oxunus"
    # Əl ilə seçilmiş video (koordinator, 2026-12-01; seçim xeber.json-a «qol» yazır — video-material): sahibin seçdiyi qol sınaq
    # paritetindən üstündür (danışıqsız video oxunuşsuz gedir). Qrup 2-də «orijinal» — orijinal səs + azərbaycanca yazı (altyazi qolu);
    # tam tərcümə qaydası montajda qalır.
    el = x.get("qol")
    if el in ("orijinal", "oxunus") and grup in (2, 3):
        qol = ("altyazi" if el == "orijinal" else "oxunus") if grup == 2 else el
        sebeb += f" — əl ilə seçilmiş qol «{el}»"
    return {"grup": grup, "qol": qol, "sebeb": sebeb, **{k: v for k, v in out.items() if v is not None}}


def tetbiq(x, q):
    """ses_qrup-u xeber.json-a yazır: oxunuşsuz qolda diktor yoxdur (ses: false), montaj orijinal səsi götürür (orijinal_ses)."""
    x = dict(x)
    x["ses_qrup"] = q
    if q["qol"] != "oxunus":
        x["ses"] = False
        x["orijinal_ses"] = True
        if q["grup"] == 1:
            x["yalniz_basliq"] = True   # danışıq özü danışır: ekranda yalnız başlıq zolağı, şərh paylaşım mətnindədir
    return x


def olc(fayl, model_adi="base", qovluq=None, pcm=None):
    def run(args):
        return subprocess.run(args, capture_output=True, text=True, timeout=180)
    if pcm is not None:
        return _yaz(pcm, model_adi, qovluq)
    pr = run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type:format=duration", "-of", "json", fayl])
    pj = json.loads(pr.stdout or "{}")
    st = pj.get("streams", [])
    olcu = {"audio": any(s.get("codec_type") == "audio" for s in st)}
    try:
        olcu["dur"] = round(float((pj.get("format") or {}).get("duration")), 1)
    except (TypeError, ValueError):
        pass
    if not olcu["audio"]:
        return olcu
    vd = run(["ffmpeg", "-hide_banner", "-nostats", "-t", str(OLCU_PENCERE_S), "-i", fayl, "-vn", "-af", "volumedetect", "-f", "null", "-"])
    m = re.search(r"mean_volume:\s*(-?[\d.]+)", vd.stderr or "")
    olcu["db"] = float(m.group(1)) if m else None
    # Səs ffmpeg ilə birbaşa massivə (16 kHz, mono, float32): faster-whisper faylı PyAV ilə açanda yeni PyAV versiyası
    # «metadata_errors» arqumentini qəbul etmir (2026-11-29, iş 46246011595) — massivlə PyAV işə düşmür.
    pcm = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-t", str(OLCU_PENCERE_S), "-i", fayl, "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
                         capture_output=True, timeout=180).stdout
    olcu["_pcm"] = pcm
    olcu.update(_yaz(pcm, model_adi, qovluq))
    return olcu


def _yaz(pcm, model_adi, qovluq=None):
    import numpy as np
    from faster_whisper import WhisperModel
    audio = np.frombuffer(pcm, dtype=np.float32)
    if not audio.size:
        return {}
    model = WhisperModel(model_adi, device="cpu", compute_type="int8", download_root=qovluq or None)
    segs, info = model.transcribe(audio, language=None, beam_size=1, vad_filter=True, condition_on_previous_text=False)
    segs = list(segs)
    probs = dict(info.all_language_probs or [])
    import video_yazi as VY
    his = VY.temiz([{"b": s.start, "s": s.end, "m": s.text, "sessiz": s.no_speech_prob, "logp": s.avg_logprob, "sixilma": s.compression_ratio} for s in segs])
    return {"e_nitq_s": round(sum(max(0.0, h["s"] - h["b"]) for h in his), 1), "e_soz": sum(len(h["m"].split()) for h in his),
            "dil": info.language, "dil_p": round(float(info.language_probability or 0), 3),
            "az_p": round(float(probs.get("az", 0)), 3), "tr_p": round(float(probs.get("tr", 0)), 3),
            "nitq_s": round(sum(max(0.0, s.end - s.start) for s in segs), 1),
            "soz": sum(len(s.text.split()) for s in segs), "metn": " ".join(s.text.strip() for s in segs)[:300]}


# Söz vaxtları (koordinator, 2026-11-30; sahib Flora Kərimova videosunu sildi: «mahnı çox yarımçıq kəsilirdi … söz yarıyarımçıq
# qalmasın»): montaj (video-serhed.cjs) klipin başını və sonunu söz/misra arasındakı fasiləyə çəkir. Dil ölçüsü ilk 30 s-dir, klip isə
# 59 s-ə qədər göstərilir (KLIP_PENCERE_S) — söz vaxtları ayrıca, klipin ilk SOZ_PENCERE_S saniyəsi üçün, eyni «base» modeli ilə.
# Oxumada Whisper zəifdir: söz tapılmasa montaj səsin enerjisinə (fasiləyə) baxır. Alınmasa sahə yazılmır.
SOZ_PENCERE_S = 60


def soz_vaxtlari(fayl, model_adi="base", qovluq=None, dil=None):
    """[[başlanğıc, son(, 1)], …] — klipin ilk SOZ_PENCERE_S saniyəsində Whisper-in eşitdiyi sözlər (saniyə, klipin öz vaxtı)."""
    import numpy as np
    from faster_whisper import WhisperModel
    pcm = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-t", str(SOZ_PENCERE_S), "-i", fayl, "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
                         capture_output=True, timeout=180).stdout
    audio = np.frombuffer(pcm, dtype=np.float32)
    if not audio.size:
        return []
    model = WhisperModel(model_adi, device="cpu", compute_type="int8", download_root=qovluq or None)
    segs, _ = model.transcribe(audio, language=dil if dil in ("az", "tr", "en", "ru") else None, beam_size=1, vad_filter=True,
                               condition_on_previous_text=False, word_timestamps=True)
    # Durğu ilə bitən söz (cümlə, misra, vergül) — üçüncü element 1: montaj ondan sonra kəsə bilər (Whisper-in söz vaxtları adətən bitişikdir).
    return [[round(float(w.start), 2), round(float(w.end), 2)] + ([1] if re.search(r"[.!?…,;:]$", (w.word or "").strip()) else [])
            for s in segs for w in (s.words or []) if w.end > w.start]


def main():
    yol = sys.argv[1]
    qovluq = os.path.dirname(os.path.abspath(yol))
    with open(yol, encoding="utf-8") as fh:
        x = json.load(fh)
    olcu = None
    fayl = (x.get("menbeVideo") or {}).get("file")
    if fayl and os.environ.get("VIDEO_SES_QRUP") != "0" and x.get("tur") != "hava" and not x.get("xidmet"):
        yer = os.path.join(qovluq, fayl)
        if os.path.exists(yer):
            try:
                olcu = olc(yer, os.environ.get("QRUP_MODEL", "base"))
            except Exception as e:  # noqa: BLE001 — ölçü alınmasa video oxunuşla gedir
                print(f"video: səs qrupu ölçülmədi — {str(e)[:160]}")
            if olcu is not None:
                pcm = olcu.pop("_pcm", None)
                if ikinci_lazim(olcu):
                    qov = os.environ.get("VIDEO_DINLE_QOVLUQ") or ""
                    base_s = f"{olcu.get('dil')} {olcu.get('dil_p')}, az {olcu.get('az_p')}, tr {olcu.get('tr_p')}, {olcu.get('soz')} söz «{(olcu.get('metn') or '')[:80]}»"
                    if not (qov and os.path.isdir(qov) and os.listdir(qov)):
                        print(f"video: səs qrupu — base əmin deyil ({base_s}), ikinci rəy alınmadı (turbo keşdə yoxdur), base ilə qərar")
                    else:
                        try:
                            ik = olc(yer, IKINCI_MODEL, qov, pcm=pcm)
                            print(f"video: səs qrupu — base əmin deyil ({base_s}); ikinci rəy {IKINCI_MODEL}: {ik.get('dil')} {ik.get('dil_p')},"
                                  f" az {ik.get('az_p')}, tr {ik.get('tr_p')}, {ik.get('nitq_s')} s, {ik.get('soz')} söz «{(ik.get('metn') or '')[:120]}»")
                            olcu = birlesdir(olcu, ik)
                        except Exception as e:  # noqa: BLE001
                            print(f"video: səs qrupu — ikinci rəy alınmadı ({str(e)[:120]}), base ilə qərar")
                olcu.pop("metn", None)
    q = qrup(x, olcu)
    if olcu is not None and olcu.get("audio") and q["grup"] != 4:
        try:
            q["sozler"] = soz_vaxtlari(os.path.join(qovluq, fayl), os.environ.get("QRUP_MODEL", "base"), dil=olcu.get("dil"))
            s = q["sozler"]
            print(f"video: söz vaxtları — {len(s)} söz" + (f", {s[0][0]}–{s[-1][1]} s" if s else " (Whisper söz eşitmədi: sərhəd səsin enerjisinə görə)"))
        except Exception as e:  # noqa: BLE001 — alınmasa montaj enerjiyə baxır
            print(f"video: söz vaxtları alınmadı — {str(e)[:120]}")
    with open(yol, "w", encoding="utf-8") as fh:
        json.dump(tetbiq(x, q), fh, ensure_ascii=False, indent=1)
    print(f"video: səs qrupu {q['grup']}, qol «{q['qol']}» — {q['sebeb']}"
          + (f" (dil {q.get('dil')}, az {q.get('az_p')}, tr {q.get('tr_p')}, nitq {q.get('nitq_s')} s, {q.get('soz')} söz, etibarlı {q.get('e_nitq_s')} s/{q.get('e_soz')} söz, {q.get('db')} dB)" if "dil" in q else "")
          + f" — {x.get('title', '')}")


if __name__ == "__main__":
    main()
