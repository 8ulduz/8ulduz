#!/bin/bash
# MÜVƏQQƏTİ (birləşmir): F1 və Enso videolarını yeni montajla qurur, əvvəl/sonra kadrları çıxarır. Heç nə paylaşmır.
set -u
mkdir -p /tmp/out
for id in 46403333756 46350760548; do
  d=/tmp/k/$id; mkdir -p $d
  url=$(curl -sf -H "authorization: Bearer $GH_TOKEN" "https://api.github.com/repos/$GITHUB_REPOSITORY/actions/runs/$id/artifacts" | jq -r '.artifacts[]|select(.name=="video-xeber")|.archive_download_url')
  curl -sfL -H "authorization: Bearer $GH_TOKEN" "$url" -o $d/a.zip && unzip -o -q $d/a.zip xeber.json video.mp4 video.json -d $d || { echo "$id: artefakt yoxdur"; continue; }
  mv $d/video.mp4 /tmp/out/$id-evvel.mp4
  mvurl=$(jq -r '.menbeVideo.url' $d/xeber.json); file=$(jq -r '.menbeVideo.file' $d/xeber.json)
  curl -sfL -A "Mozilla/5.0" "$mvurl" -o $d/$file || { echo "$id: klip yüklənmədi"; continue; }
  ffprobe -v error -show_entries format=duration -of csv=p=0 $d/$file
  VIDEO_SES=0 node .github/scripts/video-xeber.cjs $d/xeber.json $d/sonra.mp4 2>&1 | grep "video:" | cut -c1-400; mv $d/sonra.mp4 /tmp/out/$id-sonra.mp4; mv $d/sonra.json /tmp/out/$id-sonra.json
  jq -c '{duration,klipDur,klipSon,klipBas,kadrlar,parts}' /tmp/out/$id-sonra.json
  E=$(jq -r .duration $d/video.json); S=$(jq -r .duration /tmp/out/$id-sonra.json); K=$(jq -r .klipSon /tmp/out/$id-sonra.json)
  # Əvvəl: sonluğun ortası və son kadr; sonra: klipin son 0,3 s-i və sonluğun ortası.
  for t in $(jq -r '.kadrlar[-1]' $d/video.json) $(echo "$E - 0.1" | bc); do ffmpeg -v error -y -ss $t -i /tmp/out/$id-evvel.mp4 -frames:v 1 /tmp/out/$id-evvel-$t.png; done
  for t in $(echo "$K - 0.3" | bc) $(echo "$K + ($S - $K) / 2" | bc -l | cut -c1-5); do ffmpeg -v error -y -ss $t -i /tmp/out/$id-sonra.mp4 -frames:v 1 /tmp/out/$id-sonra-$t.png; done
done
ls -la /tmp/out
