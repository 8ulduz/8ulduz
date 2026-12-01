#!/bin/bash
# MÜVƏQQƏTİ (birləşmir): Rümeysa klipinin köhnə nümunəsinin ilk kadrı (60 s-lik pəncərənin 2%-i = 1,2 s) və yeni (0,3 s).
set -u
mkdir -p /tmp/out /tmp/r
api() { curl -sf -H "authorization: Bearer $GH_TOKEN" "https://api.github.com/repos/$GITHUB_REPOSITORY/$1"; }
d=/tmp/r
url=$(api "actions/runs/46622276694/artifacts" | jq -r '.artifacts[]|select(.name=="video-xeber")|.archive_download_url' | head -1)
curl -sfL -H "authorization: Bearer $GH_TOKEN" "$url" -o $d/a.zip && unzip -o -q $d/a.zip xeber.json -d $d
curl -sfL -A "Mozilla/5.0" "$(jq -r .menbeVideo.url $d/xeber.json)" -o $d/k.mp4
for t in 0.3 0.6 1.0 1.2 2.0; do ffmpeg -v error -y -ss $t -i $d/k.mp4 -frames:v 1 -vf scale=360:-2 /tmp/r/f-$t.png; done
ffmpeg -v error -y -i /tmp/r/f-1.2.png -i /tmp/r/f-0.3.png -filter_complex hstack /tmp/out/ilk-saniye-kohne-yeni.png
ffmpeg -v error -y -i /tmp/r/f-0.3.png -i /tmp/r/f-0.6.png -i /tmp/r/f-1.0.png -i /tmp/r/f-1.2.png -i /tmp/r/f-2.0.png -filter_complex hstack=5 /tmp/out/ilk-saniye-seriya.png
ls /tmp/out
