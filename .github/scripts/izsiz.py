# Birdəfəlik (2026-11-29; birləşmir): izsiz silmə üsullarının müqayisəsi — hər klipin 4 s-lik parçasında.
# Üsullar: bizim indiki (delogo + bulanıq yamaq), delogo (ffmpeg), Telea, NS (OpenCV), LaMa (kadr-kadr, yalnız yamaq ətrafı),
# su nişanının riyazi çıxarılması (çox kadrın median qradiyenti → nişanın α·rəng şəkli → geri hesablama), kəsmə (bizim cixar/zum)
# və şablon iç görüntüsü. Göstəricilər yamaq sahəsində, ətrafındakı halqa ilə müqayisədə.
import json, os, subprocess, sys, time
import numpy as np, cv2

OUT = "/tmp/izsiz"
siyahi = json.load(open(f"{OUT}/siyahi.json"))
lama = None
try:
    from simple_lama_inpainting import SimpleLama
    from PIL import Image
    t = time.time(); lama = SimpleLama(); LAMA_YUK = time.time() - t
except Exception as e:
    print("LaMa yüklənmədi:", e); LAMA_YUK = None

def oxu(fn):
    cap, fr = cv2.VideoCapture(fn), []
    while True:
        ok, f = cap.read()
        if not ok: break
        fr.append(f)
    return fr

def yaz(fn, frames, w=None):
    h0, w0 = frames[0].shape[:2]
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{w0}x{h0}", "-r", "30", "-i", "-",
                          "-vf", "scale=540:-2", "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", fn], stdin=subprocess.PIPE)
    for f in frames: p.stdin.write(np.ascontiguousarray(f).tobytes())
    p.stdin.close(); p.wait()

def maska(s, h, w, pad=6):
    m = np.zeros((h, w), np.uint8)
    for b in s["sil"]:
        x0, y0 = max(0, int(b["x0"] * w) - pad), max(0, int(b["y0"] * h) - pad)
        x1, y1 = min(w, int(np.ceil(b["x1"] * w)) + pad), min(h, int(np.ceil(b["y1"] * h)) + pad)
        m[y0:y1, x0:x1] = 255
    return m

def olc(frames, m):
    """İz göstəriciləri: kəskinlik (Laplas dispersiyası) yamaq/halqa, parlaqlıq fərqi, titrəmə (kadr fərqi) yamaq/halqa, kənar."""
    if not m.any(): return {}
    k = np.ones((15, 15), np.uint8)
    halqa = cv2.dilate(m, k, iterations=3) & ~m
    ici = cv2.erode(m, np.ones((5, 5), np.uint8)) > 0
    hq = halqa > 0
    sh, lum, tit, ken = [], [], [], []
    g_prev = None
    sinir = (cv2.dilate(m, np.ones((5, 5), np.uint8)) & ~cv2.erode(m, np.ones((5, 5), np.uint8))) > 0
    for f in frames[::3]:
        g = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY).astype(np.float32)
        L = cv2.Laplacian(g, cv2.CV_32F)
        a, b = L[ici].var() if ici.any() else 0, L[hq].var() + 1e-3
        sh.append(a / b); lum.append(abs(g[ici].mean() - g[hq].mean()) if ici.any() else 0)
        gx = cv2.Sobel(g, cv2.CV_32F, 1, 0); gy = cv2.Sobel(g, cv2.CV_32F, 0, 1)
        ken.append(np.hypot(gx, gy)[sinir].mean() / (np.hypot(gx, gy)[hq].mean() + 1e-3))
        if g_prev is not None:
            d = np.abs(g - g_prev)
            tit.append((d[ici].mean() + 1e-3) / (d[hq].mean() + 1e-3) if ici.any() else 1)
        g_prev = g
    return {"keskin": round(float(np.median(sh)), 2), "parlaq_ferq": round(float(np.median(lum)), 1),
            "titreme": round(float(np.median(tit)), 2) if tit else None, "sinir": round(float(np.median(ken)), 2)}

def bizim(frames, m):
    """Bizim indiki yol: delogo (ffmpeg) + yumşaq kənarlı bulanıq yamaq (montajın clipFilter-inə yaxın)."""
    out = []
    blur_m = cv2.GaussianBlur(cv2.dilate(m, np.ones((37, 37), np.uint8)), (37, 37), 0).astype(np.float32)[..., None] / 255
    for f in delogo_frames:
        b = cv2.blur(f, (41, 41))
        out.append((f * (1 - blur_m) + b * blur_m).astype(np.uint8))
    return out

def delogo(seg, s, h, w, fn):
    flt = []
    for b in s["sil"]:
        x, y = max(1, int(b["x0"] * w) - 4), max(1, int(b["y0"] * h) - 4)
        ww, hh = min(w - 2, int(np.ceil(b["x1"] * w)) + 4) - x, min(h - 2, int(np.ceil(b["y1"] * h)) + 4) - y
        if ww > 2 and hh > 2: flt.append(f"delogo=x={x}:y={y}:w={ww}:h={hh}")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", seg, "-vf", ",".join(flt) or "null", "-c:v", "libx264", "-crf", "16", fn], check=True)
    return oxu(fn)

def opencv(frames, m, flag):
    return [cv2.inpaint(f, m, 5, flag) for f in frames]

def lama_kadr(frames, m):
    ys, xs = np.where(m > 0)
    y0, y1, x0, x1 = max(0, ys.min() - 64), min(m.shape[0], ys.max() + 64), max(0, xs.min() - 64), min(m.shape[1], xs.max() + 64)
    out = []
    for f in frames:
        c = cv2.cvtColor(f[y0:y1, x0:x1], cv2.COLOR_BGR2RGB)
        r = np.array(lama(Image.fromarray(c), Image.fromarray(m[y0:y1, x0:x1])))[: y1 - y0, : x1 - x0]
        g = f.copy(); g[y0:y1, x0:x1] = cv2.cvtColor(r, cv2.COLOR_RGB2BGR)
        mm = m[..., None] > 0
        out.append(np.where(mm, g, f))
    return out

def su_nisani(frames, m):
    """Dekel (2017) tipli: nişanın qradiyenti kadrlarda sabitdir, səhnəninki dəyişir → median qradiyent ≈ ∇(αW). Puasson bərpası,
    W=ağ (255) fərzi, α ≤ 0.85; sonra J = (I − αW)/(1 − α)."""
    ys, xs = np.where(m > 0)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    st = np.stack([cv2.cvtColor(f[y0:y1, x0:x1], cv2.COLOR_BGR2GRAY).astype(np.float32) for f in frames_tam])
    gx = np.median(np.diff(st, axis=2, append=st[:, :, -1:]), axis=0); gy = np.median(np.diff(st, axis=1, append=st[:, -1:, :]), axis=0)
    W = np.zeros_like(gx)
    div = gx - np.roll(gx, 1, axis=1) + gy - np.roll(gy, 1, axis=0)
    for _ in range(1500):   # Yakobi, sərhəd 0
        W[1:-1, 1:-1] = 0.25 * (W[:-2, 1:-1] + W[2:, 1:-1] + W[1:-1, :-2] + W[1:-1, 2:] - div[1:-1, 1:-1])
    W = np.clip(W - np.percentile(W, 5), 0, 255)
    a = np.clip(W / 255.0, 0, 0.85)[..., None]
    out = []
    for f in frames:
        g = f.copy().astype(np.float32)
        p = g[y0:y1, x0:x1]
        g[y0:y1, x0:x1] = np.clip((p - a * 255.0) / (1 - a), 0, 255)
        out.append(g.astype(np.uint8))
    return out, float(a.max()), float(a.mean())

def ic_goruntu(frames):
    """Şablon (bulanıq fon + ortada kəskin görüntü): kəskin sətirlərin zolağı."""
    h, w = frames[0].shape[:2]
    acc = np.zeros(h, np.float64)
    for f in frames[::10]:
        g = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY).astype(np.float32)
        acc += np.abs(cv2.Sobel(g, cv2.CV_32F, 1, 0))[:, int(w * .2):int(w * .8)].mean(axis=1)
    acc = np.convolve(acc, np.ones(13) / 13, "same")
    fon = np.median(np.r_[acc[: int(h * .08)], acc[int(h * .92):]])
    ys = np.where(acc > fon * 3)[0]
    if fon <= 0 or len(ys) < h * 0.2 or (ys[0] < h * 0.05 and ys[-1] > h * 0.95): return None
    return int(ys[0]), int(ys[-1])

def kesik(f, m, s):
    """Müqayisə üçün yaxın plan: maskanın ətrafı 2× böyüdülmüş."""
    ys, xs = np.where(m > 0)
    if not len(ys): return cv2.resize(f, (270, 480))
    y0, y1, x0, x1 = max(0, ys.min() - 40), min(f.shape[0], ys.max() + 40), max(0, xs.min() - 40), min(f.shape[1], xs.max() + 40)
    c = f[y0:y1, x0:x1]
    k = min(2.0, 520 / max(1, c.shape[1]), 300 / max(1, c.shape[0]))
    return cv2.resize(c, (max(1, int(c.shape[1] * k)), max(1, int(c.shape[0] * k))), interpolation=cv2.INTER_NEAREST if k > 1 else cv2.INTER_AREA)

def lovha(cells, fn):
    H = max(c.shape[0] for _, c in cells) + 34
    row = []
    for ad, c in cells:
        p = np.full((H, c.shape[1] + 10, 3), 255, np.uint8); p[34:34 + c.shape[0], 5:5 + c.shape[1]] = c
        cv2.putText(p, ad, (6, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 0, 0), 1, cv2.LINE_AA); row.append(p)
    rows, cur, wsum = [], [], 0
    for p in row:
        if wsum + p.shape[1] > 1600 and cur: rows.append(cur); cur, wsum = [], 0
        cur.append(p); wsum += p.shape[1]
    rows.append(cur)
    W = max(sum(p.shape[1] for p in r) for r in rows)
    img = np.vstack([np.hstack(r + [np.full((H, W - sum(p.shape[1] for p in r), 3), 255, np.uint8)]) for r in rows])
    cv2.imwrite(fn, img)

hesab = []
for s in siyahi:
    if s.get("xeta") or not s.get("sil"):
        hesab.append({"id": s["id"], "ad": s.get("ad"), "xeta": s.get("xeta") or "qutu yoxdur"}); continue
    d = f"{OUT}/{s['id']}"; seg = f"{d}/seg.mp4"
    frames = oxu(seg); h, w = frames[0].shape[:2]
    frames_tam = frames
    m = maska(s, h, w)
    r = {"id": s["id"], "ad": s["ad"], "olcu": f"{w}x{h}", "qutular": [{k: (round(v, 3) if isinstance(v, float) else v) for k, v in b.items()} for b in s["sil"]],
         "sahe_faiz": round(100 * (m > 0).mean(), 2), "usullar": {}}
    mid = len(frames) // 2
    cells = [("orijinal", kesik(frames[mid], m, s))]
    def qeyd(ad, fr, t):
        r["usullar"][ad] = {"san_klip": round(t, 1), "san_kadr": round(t / len(fr), 3), **olc(fr, m)}
        cv2.imwrite(f"{d}/{ad}.jpg", cv2.resize(fr[mid], (540, int(540 * h / w))), [cv2.IMWRITE_JPEG_QUALITY, 88])
        yaz(f"{d}/{ad}.mp4", fr)
        cells.append((ad, kesik(fr[mid], m, s)))
    r["usullar"]["orijinal"] = olc(frames, m)
    cv2.imwrite(f"{d}/orijinal.jpg", cv2.resize(frames[mid], (540, int(540 * h / w))), [cv2.IMWRITE_JPEG_QUALITY, 88])
    t = time.time(); delogo_frames = delogo(seg, s, h, w, f"{d}/_delogo.mp4"); qeyd("delogo", delogo_frames, time.time() - t)
    t = time.time(); qeyd("bizim_indiki", bizim(frames, m), time.time() - t)
    t = time.time(); qeyd("telea", opencv(frames, m, cv2.INPAINT_TELEA), time.time() - t)
    t = time.time(); qeyd("ns", opencv(frames, m, cv2.INPAINT_NS), time.time() - t)
    try:
        t = time.time(); fr, amax, amean = su_nisani(frames, m); qeyd("su_nisani", fr, time.time() - t)
        r["usullar"]["su_nisani"].update({"alfa_max": round(amax, 2), "alfa_orta": round(amean, 2)})
    except Exception as e: r["usullar"]["su_nisani"] = {"xeta": str(e)[:120]}
    if lama:
        try: t = time.time(); qeyd("lama", lama_kadr(frames, m), time.time() - t)
        except Exception as e: r["usullar"]["lama"] = {"xeta": str(e)[:160]}
    # Kəsmə: bizim plan (cixar/zum) — görüntünün neçə faizi itir, örtüklərin neçəsi kadrdan çıxır.
    k = s.get("kesim")
    r["kesme"] = {"z": k.get("z"), "cixan": k.get("cixan"), "gorunen_faiz": round(100 / (k.get("z") or 1) ** 2, 1)} if k else None
    ic = ic_goruntu(frames)
    if ic:
        y0, y1 = ic
        r["ic_goruntu"] = {"y0": y0, "y1": y1, "hundurluk_faiz": round(100 * (y1 - y0) / h, 1),
                           "ortuk_icinde": [b.get("tip") for b in s["sil"] if b["y1"] * h > y0 and b["y0"] * h < y1]}
        cells.append(("ic_goruntu", kesik(frames[mid][y0:y1], np.zeros((y1 - y0, w), np.uint8), s)))
    lovha(cells, f"{d}/muqayise.jpg")
    hesab.append(r); print(json.dumps(r, ensure_ascii=False))
json.dump({"lama_yuklenme_s": LAMA_YUK, "kliplər": hesab}, open(f"{OUT}/olcu.json", "w"), ensure_ascii=False, indent=1)
