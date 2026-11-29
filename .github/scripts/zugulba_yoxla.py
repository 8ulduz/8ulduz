#!/usr/bin/env python3
"""Zuğulba gözətçisi (zugulba-yoxla.yml): canlı lentdə Zuğulba Xronikasında güclü sübutu olmayan qeyd varmı.

Sahib, 2026-11-29: «bu problem bir daha olmasın! Zuğulbaya yad xəbər düşməsin!» — Bakupost-un «Nazir bu xəbəri prezidentə ağlayaraq
çatdırdı» xəbəri (Türkiyə Prezidenti) Zuğulbada idi və bunu sahib özü gördü. Bu yoxlama növbəti sızmanı sahibdən əvvəl bizə göstərir.

Qayda updater.py-dakı ilə eynidir (chronicle_named, chronicle_decide), amma yaddaşa (data/zugulba.json) güvənilmir: canlı saytın
news.json-u oxunur və başlığında ad olmayan hər qeydin səhifəsi YENİDƏN oxunur. Sübut: rəsmi səhifə; başlıqda ad və ya «Azərbaycan
Prezidenti»; xülasədə və ya mətnin girişində birinci rəhbər bizim Prezidentdir; eyni hadisənin kartında adlı başlıq. Qalan hər qeyd
siyahıya düşür. Yalnız oxuyur: sayta, lentə, main-ə yazmır."""
import argparse
import concurrent.futures
import json
import os
import pathlib
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
import updater  # noqa: E402

LIVE = "https://8ulduz.az/data/news.json"
WHY = {"başqa": "mətndə birinci rəhbər bizim Prezident deyil", "yox": "xülasədə və mətnin girişində ad yoxdur",
       "oxunmadı": "səhifə oxunmadı, başqa sübut yoxdur"}


def doubt(a, read=None):
    """Qeydin Zuğulbada olmasına şübhənin səbəbi; sübut varsa None."""
    read = read or updater._chronicle_page
    lang = a.get("lang") or "az"
    if a.get("source") in updater.OFFICIAL_SOURCES:
        return None
    if a.get("source") in updater.WORLD_SOURCES:
        return "xarici mənbə Zuğulbada"
    if updater.chronicle_named(updater.norm_az(a.get("title") or ""), lang):
        return None
    if not updater.chronicle_candidate(a):
        return "başlıqda rəhbərlik sübutu yoxdur"
    summary = updater.chronicle_summary_verdict(a)
    page = read(a)
    if page is None:
        page = read(a)   # şəbəkə xətası ola bilər: bir dəfə də
    by = updater.chronicle_decide(summary, page, a.get("alts"))
    if by not in updater.CHRONICLE_PROVEN:
        return WHY[by]
    if page == -1:
        return "xülasə bizim Prezidenti göstərir, səhifədə isə birinci rəhbər başqasıdır"
    return None


def audit(articles, read=None, workers=8):
    """Zuğulbadakı qeydlər və şübhəli olanlar: (sayı, [{…, "why": səbəb}])."""
    rows = [a for a in articles if isinstance(a, dict) and a.get("category") == "prezident"]
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        reasons = list(ex.map(lambda a: doubt(a, read), rows))
    return len(rows), [dict(a, why=why) for a, why in zip(rows, reasons) if why]


def report(total, flagged, where):
    if not flagged:
        return f"Zuğulba təmizdir: {total} qeydin hamısının sübutu var ({where}).\n"
    lines = [f"Zuğulba Xronikasında {total} qeyddən {len(flagged)}-nin güclü sübutu yoxdur ({where}).", "",
             "Hər birini mənbədən yoxlayın: yad xəbərdirsə qayda (`updater.py`, `chronicle_verdict` / `page_lead`) sızdırır.", ""]
    for a in flagged:
        lines.append(f"- **{a.get('source')}**, {str(a.get('publishedAt') or '')[:16]} — [{a.get('title')}]({a.get('sourceUrl')}) — {a['why']}")
    lines += ["", "Sahibin qaydası (2026-11-29): şübhə varsa xəbər Zuğulbaya düşmür. `docs/qirmizi-xetler.md`, «Zuğulba: yalnız müsbət sübutla»."]
    return "\n".join(lines) + "\n"


def load(source):
    if source.startswith(("http://", "https://")):
        req = urllib.request.Request(source, headers={"User-Agent": updater.UA, "Cache-Control": "no-cache"})
        with urllib.request.urlopen(req, timeout=30) as r:
            doc = json.loads(r.read().decode("utf-8"))
    else:
        doc = json.loads(pathlib.Path(source).read_text(encoding="utf-8"))
    articles = doc.get("articles") if isinstance(doc, dict) else doc
    if not isinstance(articles, list) or not articles:
        raise ValueError("lent boşdur və ya oxunmadı")
    return articles


def main(argv=None):
    args = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    args.add_argument("source", nargs="?", default=LIVE, help="news.json ünvanı və ya faylı (susmaya görə canlı sayt)")
    args.add_argument("--out", help="hesabat faylı (issue mətni)")
    opts = args.parse_args(argv)
    try:
        total, flagged = audit(load(opts.source))
    except Exception as e:
        print(f"::error::Zuğulba yoxlanmadı: {e!r}")
        return 2
    text = report(total, flagged, opts.source)
    print(text)
    if opts.out:
        pathlib.Path(opts.out).write_text(text, encoding="utf-8")
    for name, value in (("GITHUB_OUTPUT", f"say={len(flagged)}\n"), ("GITHUB_STEP_SUMMARY", text)):
        if os.environ.get(name):
            with open(os.environ[name], "a", encoding="utf-8") as f:
                f.write(value)
    return 0


if __name__ == "__main__":
    sys.exit(main())
