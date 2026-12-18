"""Bir açıq video. Şəxsi hesab, kuki, pleylist və giriş tələb edən ünvan işlətmir."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
from urllib.parse import urlsplit
from urllib.request import urlopen

WHEEL = "https://files.pythonhosted.org/packages/c8/b0/648ddb4e9c0a03af66f85e363f8034def1ca281c48e73118238e00676299/yt_dlp-2026.12.12-py3-none-any.whl"
SHA = "76b13e5485f34841bf10807be1103bb9d8e0551c0aef9aedbfd0e8eb69d9d974"
LIMIT = 40_000_000
SITES = {
    "youtube.com": ("youtube.com", "youtu.be", "googlevideo.com", "youtubei.googleapis.com", "ytimg.com"),
    "tiktok.com": ("tiktok.com", "tiktokv.com", "tiktokcdn.com", "tiktokcdn-us.com", "tiktokcdn-eu.com", "byteoversea.com"),
    "facebook.com": ("facebook.com", "fb.watch", "fbcdn.net", "fbsbx.com"),
    "instagram.com": ("instagram.com", "cdninstagram.com", "fbcdn.net"),
}


def host_ok(host, domains):
    return bool(host and any(host == d or host.endswith("." + d) for d in domains))


def icaze(url, domains):
    u = urlsplit(url)
    if u.scheme != "https" or u.username is not None or u.port not in (None, 443) or not host_ok(u.hostname, domains):
        raise ValueError("host")


def paket(cache):
    # Təmiz runner-də yalnız ilk keçiddə. İmzalanmamış yenilənmə və pip quraşdırması yoxdur.
    path = cache / WHEEL.rsplit("/", 1)[1]
    if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != SHA:
        with urlopen(WHEEL, timeout=12) as res:
            data = res.read(6_000_000)
        if hashlib.sha256(data).hexdigest() != SHA:
            raise ValueError("paket")
        with tempfile.NamedTemporaryFile(dir=cache, delete=False) as f:
            f.write(data)
        os.replace(f.name, path)
    sys.path.insert(0, str(path))


def endir(url, cache):
    name = urlsplit(url).hostname
    site = next(k for k in SITES if host_ok(name, (k,)) or (name == "fb.watch" and k == "facebook.com"))
    allowed = SITES[site]
    icaze(url, allowed)
    paket(cache)
    from yt_dlp import YoutubeDL
    from yt_dlp.networking import Request

    # İstiqamətləndirmələr də yalnız həmin xidmətin serverlərinə getsin.
    def audit(event, args):
        if event == "socket.getaddrinfo" and not host_ok(args[0], allowed):
            raise PermissionError("host")
        if event == "urllib.Request":
            icaze(args[0], allowed)
    sys.addaudithook(audit)

    class Public(YoutubeDL):
        def urlopen(self, req):
            icaze(req if isinstance(req, str) else req.url, allowed)
            return super().urlopen(req)

    with Public({"quiet": True, "no_warnings": True, "noplaylist": True, "cachedir": False,
                 "proxy": "", "socket_timeout": 10, "retries": 1, "extractor_retries": 1,
                 "js_runtimes": {}, "ignore_no_formats_error": False, "playlistend": 1,
                 "format": "best[protocol=https][ext=mp4][height<=1280]/bestvideo[protocol=https][ext=mp4][height<=1280]+bestaudio[protocol=https][ext=m4a]/best[protocol=https]"}) as y:
        info = y.extract_info(url, download=False)
        if info.get("_type", "video") != "video" or info.get("is_live") or info.get("availability") not in (None, "public", "unlisted"):
            raise ValueError("video")
        tracks = info.get("requested_formats") or [info]
        if not 1 <= len(tracks) <= 2:
            raise ValueError("tracks")
        left = LIMIT
        for i, track in enumerate(tracks):
            if track.get("has_drm") or track.get("protocol") != "https":
                raise ValueError("format")
            with y.urlopen(Request(track["url"], headers=track.get("http_headers", {}))) as res:
                size = int(res.headers.get("Content-Length") or 0)
                if size > left:
                    raise OverflowError
                with open(f"part{i}.mp4", "xb") as output:
                    while chunk := res.read(262144):
                        left -= len(chunk)
                        if left < 0:
                            raise OverflowError
                        output.write(chunk)
                    if not output.tell() or (size and output.tell() != size):
                        raise ValueError("size")
        if len(tracks) == 2:
            args = ["ffmpeg", "-nostdin", "-loglevel", "error"]
            for n in range(2):
                args += ["-protocol_whitelist", "file", "-f", "mov", "-i", f"part{n}.mp4"]
            subprocess.run(args + ["-map", "0:v:0", "-map", "1:a:0", "-c", "copy", "clip.mp4"],
                           check=True, timeout=20)
        else:
            os.replace("part0.mp4", "clip.mp4")
        if Path("clip.mp4").stat().st_size > LIMIT:
            raise OverflowError
        return {"ok": True, "title": str(info.get("title") or "")[:300],
                "source": str(info.get("uploader") or info.get("channel") or "")[:100],
                "account": str(info.get("uploader_id") or "")[:100]}


if __name__ == "__main__":
    try:
        result = endir(sys.argv[1], Path(sys.argv[2]))
    except OverflowError:
        result = {"ok": False, "size": True}
    except Exception:
        result = {"ok": False}
    print(json.dumps(result))
