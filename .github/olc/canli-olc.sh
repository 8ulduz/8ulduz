#!/bin/bash
# MÜVƏQQƏTİ (birləşmir): canlı videoların keyfiyyəti (ölçü, bitrate, blurdetect) və «fi» olan yazının kadrı. Heç nə paylaşmır.
# RUNS — iş nömrələri (boşluqla).
set -u
mkdir -p /tmp/out
api() { curl -sf -H "authorization: Bearer $GH_TOKEN" "https://api.github.com/repos/$GITHUB_REPOSITORY/$1"; }
for id in $RUNS; do
  d=/tmp/c/$id; mkdir -p $d
  url=$(api "actions/runs/$id/artifacts" | jq -r '.artifacts[]|select(.name=="video-xeber" and (.expired|not))|.archive_download_url' | head -1)
  [ -z "$url" ] && { echo "$id: artefakt yoxdur"; continue; }
  curl -sfL -H "authorization: Bearer $GH_TOKEN" "$url" -o $d/a.zip && unzip -o -q $d/a.zip 'video.*' -d $d || continue
  [ -f $d/video.mp4 ] || { echo "$id: video yoxdur"; continue; }
  dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 $d/video.mp4)
  vb=$(ffprobe -v error -select_streams v:0 -show_entries stream=bit_rate -of csv=p=0 $d/video.mp4)
  sz=$(stat -c %s $d/video.mp4)
  enc=$(ffprobe -v error -show_entries stream_tags=encoder:format_tags=encoder -of csv=p=0 $d/video.mp4 | tr '\n' ' ')
  x264=$(strings $d/video.mp4 | grep -m1 -o 'x264 - core[^ ]* .\{0,0\}' ; strings $d/video.mp4 | grep -m1 -o 'subme=[0-9]* \|me=[a-z]*' | head -2 | tr '\n' ' ')
  pre=$(strings $d/video.mp4 | grep -m1 -o 'rc_lookahead=[0-9]*')
  blur=$(ffmpeg -hide_banner -nostats -i $d/video.mp4 -vf "select='not(mod(n\,15))',blurdetect" -an -f null - 2>&1 | grep -o 'blur mean: [0-9.]*' | tail -1)
  echo "$id: $(jq -r '.title' $d/video.json | cut -c1-60) | ${dur}s, $(echo "$sz/1000000" | bc -l | cut -c1-5) MB, video $(( ${vb:-0} / 1000 )) kb/s, $pre, $x264 | $blur"
  ffmpeg -v error -y -ss 2.0 -i $d/video.mp4 -frames:v 1 /tmp/out/$id-kadr.png
  if [ -f $d/video.ass ]; then
    grep '^Dialogue' $d/video.ass | grep -iE '(^|[^\\])f[iıl]' | grep -E ',(Head|Cap|Outro),' | head -3 > $d/fi.txt
    if [ -s $d/fi.txt ]; then
      l=$(head -1 $d/fi.txt); t0=$(echo "$l" | cut -d, -f2); t1=$(echo "$l" | cut -d, -f3)
      s0=$(echo "$t0" | awk -F: '{print $1*3600+$2*60+$3}'); s1=$(echo "$t1" | awk -F: '{print $1*3600+$2*60+$3}')
      t=$(echo "($s0+$s1)/2" | bc -l | cut -c1-5)
      echo "  fi sətri ($t s): $(echo "$l" | cut -d, -f4,10- | sed 's/{[^}]*}//g' | cut -c1-140)"
      ffmpeg -v error -y -ss $t -i $d/video.mp4 -frames:v 1 /tmp/out/$id-fi.png
    fi
  fi
done
ls -la /tmp/out
# Yaxın plan: sonluqdakı «tərəfindən» (x 500–1000, y 690–780), 3 dəfə böyüdülmüş; yuxarı — ilk RUNS-un sonuncusu (əvvəl), aşağı — birincisi (sonra).
set -- $RUNS
son=$1; for x in $RUNS; do evvel=$x; done
[ -n "${ZUM_EVVEL:-}" ] && evvel=$ZUM_EVVEL
for v in $evvel $son; do ffmpeg -v error -y -i /tmp/out/$v-fi.png -vf "crop=500:90:500:690,scale=1500:270:flags=neighbor" /tmp/out/$v-zum.png; done
ffmpeg -v error -y -i /tmp/out/$evvel-zum.png -i /tmp/out/$son-zum.png -filter_complex vstack /tmp/out/terefinden-evvel-sonra.png
ffmpeg -v error -y -i /tmp/out/46482747508-fi.png -vf "crop=1000:420:40:1060" /tmp/out/filmi-evvel.png 2>/dev/null
ls /tmp/out | grep -E 'zum|evvel'
