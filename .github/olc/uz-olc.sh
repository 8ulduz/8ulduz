#!/bin/bash
# MÜVƏQQƏTİ (birləşmir): «tam en» rejimi — La Nayt (46587445540) və Zelenski (46494756033) yeni montajla.
set -u
mkdir -p /tmp/out
api() { curl -sf -H "authorization: Bearer $GH_TOKEN" "https://api.github.com/repos/$GITHUB_REPOSITORY/$1"; }
for id in 46587445540 46494756033; do
  d=/tmp/t/$id; mkdir -p $d
  url=$(api "actions/runs/$id/artifacts" | jq -r '.artifacts[]|select(.name=="video-xeber")|.archive_download_url' | head -1)
  curl -sfL -H "authorization: Bearer $GH_TOKEN" "$url" -o $d/a.zip && unzip -o -q $d/a.zip xeber.json kadr-2.png -d $d
  curl -sfL -A "Mozilla/5.0" --max-time 120 "$(jq -r .menbeVideo.url $d/xeber.json)" -o $d/$(jq -r .menbeVideo.file $d/xeber.json) || { echo "$id: klip yoxdur"; continue; }
  VIDEO_SES=0 node .github/scripts/video-xeber.cjs $d/xeber.json $d/sonra.mp4 2>&1 | grep -E "video: (üz|1080)" | cut -c1-260
  ffmpeg -v error -y -ss 2.5 -i $d/sonra.mp4 -frames:v 1 $d/sonra.png
  ffmpeg -v error -y -i $d/kadr-2.png -i $d/sonra.png -filter_complex "[0]scale=540:-2[a];[1]scale=540:-2[b];[a][b]hstack" /tmp/out/$id-tam-en-evvel-sonra.png
done
ls /tmp/out
