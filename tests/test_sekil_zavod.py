"""Şəkil zavodu (.github/scripts/sekil_zavod.py; sahib 2026-12-10: «şəkil ani olmur … peşəkar proqramçı kimi yol tap»)."""
import importlib.util, io, json, pathlib, subprocess, sys, tempfile, unittest, urllib.error

try:
    import PIL  # noqa: F401  CI-də Pillow yoxdursa şəkil testləri keçilir, qalanları işləyir
    HAS_PIL = True
except ImportError:
    HAS_PIL = False

ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("sekil_zavod", ROOT / ".github" / "scripts" / "sekil_zavod.py")
z = importlib.util.module_from_spec(spec)
spec.loader.exec_module(z)

URLS = ["https://www.trend.az/media/2026/09/17/document_1_concept.jpg", "https://report.az/şəkil (1).jpg?x=1&y=ə",
        "https://images.report.az/2026/12/10/1y0Mq_1200.jpg"]


class SekilZavodTest(unittest.TestCase):
    def test_r2_key_is_the_workers_key(self):
        """Zavod şəkli Worker-in axtardığı açarla yazır (worker.js canonical + r2Key) — Worker dəyişmir."""
        js = (f"import('{(ROOT / '.github/img-worker/worker.js').as_uri()}').then(async m => {{ const out = []; for (const u of {json.dumps(URLS)}) "
              "for (const w of [168, 360, 640]) { const c = m.canonical(new URLSearchParams({url: u, w: String(w), we: '', output: 'webp', q: '70'})); "
              "out.push(await m.r2Key(c.query)); } console.log(JSON.stringify(out)); })")
        got = json.loads(subprocess.run(["node", "--input-type=module", "-e", js], capture_output=True, text=True, check=True, cwd=ROOT).stdout)
        assert got == [z.r2_key(u, w) for u in URLS for w in (168, 360, 640)]
        assert set(z.WIDTHS) == {36, 40, 48, 96, 112, 168, 360, 480, 640, 720, 960}
        assert z.KEEP == "public, max-age=31536000, immutable"


    def test_targets_follow_what_the_site_asks(self):
        with tempfile.TemporaryDirectory() as tmp:
            d = pathlib.Path(tmp)
            first = [{"imageUrl": f"https://a.az/{i}.jpg", "category": "gundem", "publishedAt": "2026-12-10T10:0%d:00+00:00" % i} for i in range(3)]
            first.append({"imageUrl": "https://president.az/p.jpg", "category": "prezident"})
            first.append({"imageUrl": "https://a.az/logo.svg", "category": "gundem"})
            first.append({"imageUrl": "https://metbuat.az/x.jpg", "category": "gundem"})
            (d / "first.json").write_text(json.dumps({"articles": first}), encoding="utf-8")
            (d / "latest.json").write_text(json.dumps({"articles": [{"imageUrl": "https://b.az/1.jpg"}]}), encoding="utf-8")
            (d / "news.json").write_text(json.dumps({"articles": [{"imageUrl": "https://c.az/1.jpg", "publishedAt": "2026-12-10"}]}), encoding="utf-8")
            t = z.targets(d)
        assert t[:3] == [("https://a.az/0.jpg", 640), ("https://a.az/1.jpg", 640), ("https://a.az/1.jpg", 480)], "ilk ekranın slaydları əvvəl"
        assert ("https://president.az/p.jpg", 168) in t and ("https://b.az/1.jpg", 360) in t and ("https://c.az/1.jpg", 360) in t
        assert not any("svg" in s or "metbuat" in s for s, _ in t), "sayt kiçiltmədiyi şəkil (svg, PROXY_SKIP) yoxdur"


class FakeNet:
    def __init__(self, have=(), deny=False):
        self.have, self.deny, self.puts, self.calls = set(have), deny, {}, []

    def __call__(self, req, timeout=None):
        self.calls.append((req.get_method(), req.full_url))
        if ".r2.cloudflarestorage.com" in req.full_url:
            assert req.headers.get("Authorization", "").startswith("AWS4-HMAC-SHA256 Credential=AK/") and "X-amz-content-sha256" in req.headers
            key = req.full_url.split("/8ulduz-sekil/", 1)[1]
            if self.deny:
                raise urllib.error.HTTPError(req.full_url, 403, "Forbidden", {}, None)
            if req.get_method() == "HEAD":
                if key in self.have:
                    return Resp(b"", 200)
                raise urllib.error.HTTPError(req.full_url, 404, "Not Found", {}, None)
            self.puts[key] = (req.data, req.headers.get("Content-type"), req.headers.get("Cache-control"))
            return Resp(b"", 200)
        from PIL import Image
        buf = io.BytesIO()
        Image.new("RGB", (1200, 800), (200, 30, 30)).save(buf, "JPEG")
        return Resp(buf.getvalue(), 200, "image/jpeg")


class Resp:
    def __init__(self, body, status, ctype=""):
        self.body, self.status, self.headers = body, status, {"Content-Type": ctype}

    def read(self, n=-1):
        return self.body

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


CFG = {"key": "AK", "secret": "SK", "endpoint": "https://acc.r2.cloudflarestorage.com"}


class ZavodYazirTest(unittest.TestCase):
    @unittest.skipUnless(HAS_PIL, "Pillow yoxdur")
    def test_makes_a_small_webp_once_and_remembers(self):
        from PIL import Image
        with tempfile.TemporaryDirectory() as tmp:
            d = pathlib.Path(tmp)
            (d / "latest.json").write_text(json.dumps({"articles": [{"imageUrl": "https://b.az/1.jpg"}]}), encoding="utf-8")
            net, mem = FakeNet(), d / "mem.json"
            stats = z.run(d, mem, cfg=CFG, opener=net, now=1000)
            assert stats == {"yazıldı": 1}
            key = z.r2_key("https://b.az/1.jpg", 360)
            body, ctype, cache = net.puts[key]
            im = Image.open(io.BytesIO(body))
            assert (im.format, im.size, ctype, cache) == ("WEBP", (360, 240), "image/webp", "public, max-age=31536000, immutable")
            n = len(net.calls)
            z.run(d, mem, cfg=CFG, opener=net, now=1100)
            assert len(net.calls) == n, "hazır şəkil təkrar yoxlanmır"


    @unittest.skipUnless(HAS_PIL, "Pillow yoxdur")
    def test_existing_image_is_not_downloaded_and_403_stops_for_an_hour(self):
        with tempfile.TemporaryDirectory() as tmp:
            d = pathlib.Path(tmp)
            (d / "latest.json").write_text(json.dumps({"articles": [{"imageUrl": "https://b.az/1.jpg"}]}), encoding="utf-8")
            net = FakeNet(have={z.r2_key("https://b.az/1.jpg", 360)})
            assert z.run(d, d / "m1.json", cfg=CFG, opener=net, now=1000) == {"var": 1}
            assert not any("b.az" in u for _m, u in net.calls), "R2-də varsa orijinal yüklənmir"
            deny = FakeNet(deny=True)
            assert z.run(d, d / "m2.json", cfg=CFG, opener=deny, now=1000) == {"icazə yoxdur": 1}
            assert z.run(d, d / "m2.json", cfg=CFG, opener=deny, now=1000 + 600) == {"skipped": "icazə"}


    def test_no_keys_does_nothing(self):
        assert z.r2_config({}) is None
        assert z.run(pathlib.Path("."), "/dev/null", cfg=None) == {"skipped": "açar"} if not z.r2_config() else True


    def test_pipeline_keeps_r2_keys_away_from_the_news_process(self):
        sh = (ROOT / ".github/scripts/pipeline.sh").read_text(encoding="utf-8")
        assert 'py_t() { env -u GH_TOKEN -u GITHUB_TOKEN -u R2_ENDPOINT -u R2_ACCESS_KEY_ID -u R2_SECRET_ACCESS_KEY timeout -k 5 "$@"; }' in sh
        assert '.github/scripts/sekil_zavod.py" "$WORK/data" "$STATE/sekil-zavod.json"' in sh
        wf = (ROOT / ".github/workflows/update.yml").read_text(encoding="utf-8")
        assert "R2_SECRET_ACCESS_KEY: ${{ secrets.R2_SECRET_ACCESS_KEY }}" in wf and 'pillow==11.3.0' in wf
