#!/bin/bash
# MÜVƏQQƏTİ (birləşmir): kiçik hərfli loqo «8ulduz.az» (logo-kicik.png) — eyni xəbəri main-in və bu budağın montajı ilə qurur, əvvəl/sonra kadrları
# yan-yana çıxarır (blok, sonluq, görüntüsüz video). Heç nə paylaşmır.
set -u
mkdir -p /tmp/out /tmp/k
git worktree add -q /tmp/main origin/main
api() { curl -sf -H "authorization: Bearer $GH_TOKEN" "https://api.github.com/repos/$GITHUB_REPOSITORY/$1"; }
n=0
for id in $(api "actions/workflows/sosial-video.yml/runs?branch=main&status=success&per_page=40" | jq -r '.workflow_runs[]|select(.event!="pull_request")|.id'); do
  [ $n -ge 1 ] && break
  url=$(api "actions/runs/$id/artifacts" | jq -r '.artifacts[]|select(.name=="video-xeber" and (.expired|not))|.archive_download_url' | head -1)
  [ -z "$url" ] && continue
  d=/tmp/k/$id; mkdir -p $d
  curl -sfL -H "authorization: Bearer $GH_TOKEN" "$url" -o $d/a.zip && unzip -o -q $d/a.zip xeber.json -d $d || continue
  mvurl=$(jq -r '.menbeVideo.url // empty' $d/xeber.json); file=$(jq -r '.menbeVideo.file // empty' $d/xeber.json)
  [ -z "$mvurl" ] && continue
  curl -sfL -A "Mozilla/5.0" --max-time 120 "$mvurl" -o $d/$file || { echo "$id: klip yüklənmədi"; continue; }
  echo "iş $id: $(jq -r .title $d/xeber.json)"
  jq 'del(.menbeVideo)' $d/xeber.json > $d/tund.json
  for v in evvel sonra; do
    s=$([ $v = evvel ] && echo /tmp/main || echo .)
    VIDEO_SES=0 node $s/.github/scripts/video-xeber.cjs $d/xeber.json $d/$v.mp4 2>&1 | grep -E "video:" | cut -c1-300
    VIDEO_SES=0 VIDEO_REAL=0 node $s/.github/scripts/video-xeber.cjs $d/tund.json $d/$v-tund.mp4 2>&1 | grep -E "video:" | cut -c1-300
  done
  [ -f $d/sonra.mp4 ] && [ -f $d/evvel.mp4 ] || continue
  n=$((n+1))
  D=$(jq -r .duration $d/sonra.json); DT=$(jq -r .duration $d/sonra-tund.json)
  for v in evvel sonra; do
    ffmpeg -v error -y -ss 2.0 -i $d/$v.mp4 -frames:v 1 $d/$v-blok.png
    ffmpeg -v error -y -ss $(echo "$D - 1.0" | bc) -i $d/$v.mp4 -frames:v 1 $d/$v-son.png
    ffmpeg -v error -y -ss 2.0 -i $d/$v-tund.mp4 -frames:v 1 $d/$v-tund.png
  done
  # Yan-yana (sol: əvvəl, sağ: sonra), yarım ölçüdə; və loqo sətrinin yaxın planı.
  for k in blok son tund; do
    ffmpeg -v error -y -i $d/evvel-$k.png -i $d/sonra-$k.png -filter_complex "[0]scale=540:-1[a];[1]scale=540:-1[b];[a][b]hstack" /tmp/out/$id-$k-evvel-sonra.png
  done
  # Loqo sətri: blokda loqonun y-si video.json-da yoxdur — ASS-dən götürülür (Brand sətri).
  VIDEO_SES=0 VIDEO_ASS=1 node .github/scripts/video-xeber.cjs $d/xeber.json $d/ass.mp4 >/dev/null 2>&1
  y=$(grep -m1 'Brand' $d/ass.ass 2>/dev/null | grep -o 'pos([0-9]*,[0-9]*' | cut -d, -f2)
  [ -n "$y" ] || y=1300
  top=$((y - 70))
  for v in evvel sonra; do ffmpeg -v error -y -i $d/$v-blok.png -vf "crop=700:90:60:$top" $d/$v-zum.png; done
  ffmpeg -v error -y -i $d/evvel-zum.png -i $d/sonra-zum.png -filter_complex vstack /tmp/out/$id-loqo-zum.png
  cp $d/sonra.json /tmp/out/$id-sonra.json
done
ls -la /tmp/out
