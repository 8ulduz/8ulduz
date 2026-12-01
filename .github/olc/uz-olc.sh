#!/bin/bash
# MÜVƏQQƏTİ (birləşmir): Rümeysa (iş 46622276694) main və bu budağın montajı ilə, əvvəl/sonra kadrlar; ilk saniyənin kadrı;
# son 3 günün ölçüsü (uz-olc.cjs). Heç nə paylaşmır.
set -u
mkdir -p /tmp/out /tmp/r
git worktree add -q /tmp/main origin/main
api() { curl -sf -H "authorization: Bearer $GH_TOKEN" "https://api.github.com/repos/$GITHUB_REPOSITORY/$1"; }
d=/tmp/r
url=$(api "actions/runs/46622276694/artifacts" | jq -r '.artifacts[]|select(.name=="video-xeber")|.archive_download_url' | head -1)
curl -sfL -H "authorization: Bearer $GH_TOKEN" "$url" -o $d/a.zip && unzip -o -q $d/a.zip xeber.json -d $d
curl -sfL -A "Mozilla/5.0" "$(jq -r .menbeVideo.url $d/xeber.json)" -o $d/klip-menbe.mp4
dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 $d/klip-menbe.mp4); echo "klip $dur s"
# İlk saniyə: köhnə nümunənin ilk kadrı (2%) və yeninin (0,3 s).
t0=$(echo "$dur * 0.02" | bc -l | cut -c1-5)
ffmpeg -v error -y -ss 0.3 -i $d/klip-menbe.mp4 -frames:v 1 -vf scale=360:-2 /tmp/r/y.png
ffmpeg -v error -y -ss $t0 -i $d/klip-menbe.mp4 -frames:v 1 -vf scale=360:-2 /tmp/r/k.png
ffmpeg -v error -y -i /tmp/r/k.png -i /tmp/r/y.png -filter_complex hstack /tmp/out/ilk-saniye-kohne-yeni.png
echo "köhnə ilk kadr $t0 s, yeni 0.3 s"
for v in evvel sonra; do
  s=$([ $v = evvel ] && echo /tmp/main || echo .)
  VIDEO_SES=0 node $s/.github/scripts/video-xeber.cjs $d/xeber.json $d/$v.mp4 2>&1 | grep -E "video: (üz|klip|1080)" | cut -c1-260
done
for t in 2 6 10; do
  for v in evvel sonra; do ffmpeg -v error -y -ss $t -i $d/$v.mp4 -frames:v 1 -vf scale=540:-2 $d/$v-$t.png; done
  ffmpeg -v error -y -i $d/evvel-$t.png -i $d/sonra-$t.png -filter_complex hstack /tmp/out/rumeysa-$t-evvel-sonra.png
done
node .github/olc/uz-olc.cjs 2>&1 | tail -80
ls /tmp/out
