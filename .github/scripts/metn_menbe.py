"""Xəbər mətni işinin (metn.cjs) mənbə tərəfi: şəbəkə və «sahibi gözlə» yoxlaması. Giriş stdin-də JSON, cavab stdout-da JSON.

  menbe    ["https://…", …]   → {"https://…": "məqalənin mətni" və ya ""}
  sahib    ["mətn", …]        → [true, false, …]   (oz_xeber.needs_owner: Prezident və birinci vitse-prezident)
"""
import json
import os
import pathlib
import sys
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT), str(ROOT / ".github" / "scripts")]


def menbe(urls, oxu=None):
    if oxu is None:
        import ses
        oxu = ses.source_text
    lentler = {}

    def bir(u):
        try:
            return u, " ".join(str(oxu({"sourceUrl": u}, lentler, wait=0) or "").split())
        except Exception:   # bir mənbənin xətası qalanlarını saxlamır
            return u, ""
    with ThreadPoolExecutor(8) as h:
        return dict(h.map(bir, dict.fromkeys(urls)))


def sahib(metnler):
    import oz_xeber
    return [oz_xeber.needs_owner(m) for m in metnler]


if __name__ == "__main__":
    data = json.loads(sys.stdin.buffer.read().decode("utf-8"))
    out = {"menbe": menbe, "sahib": sahib}[sys.argv[1]](data)
    # updater.py idxalda jurnala yaza bilər: cavab ayrıca sətirdə, işarə ilə.
    sys.stdout.buffer.write(("\n@@" + json.dumps(out, ensure_ascii=False) + "\n").encode("utf-8"))
    sys.stdout.flush()
    os._exit(0)   # gec cavab verən mənbənin axını işi saxlamasın
