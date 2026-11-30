#!/bin/bash
# MÜVƏQQƏTİ (birləşmir): Flora Kərimova klipi (iş 46471714080) — paylaşılan video (əvvəl) və yeni sərhədlə montaj (sonra), səs dalğası;
# sonra son 3 günün videolarının ölçüsü (serhed-olc.cjs). Heç nə paylaşmır.
set -u
mkdir -p /tmp/out /tmp/f
api() { curl -sf -H "authorization: Bearer $GH_TOKEN" "https://api.github.com/repos/$GITHUB_REPOSITORY/$1"; }
d=/tmp/f
url=$(api "actions/runs/46471714080/artifacts" | jq -r '.artifacts[]|select(.name=="video-xeber")|.archive_download_url' | head -1)
curl -sfL -H "authorization: Bearer $GH_TOKEN" "$url" -o $d/a.zip && unzip -o -q $d/a.zip xeber.json video.json video.mp4 -d $d
jq -c '{duration,klipDur,klipSon,klipBas,voice,ses_qrup}' $d/video.json
jq -c '.menbeVideo' $d/xeber.json
node -e '
const fs=require("fs"),path=require("path"),{execFileSync}=require("child_process");
const VK=require(path.resolve(".github/scripts/video-kanal.cjs")),M=require(path.resolve(".github/scripts/video-menbe.cjs"));
(async()=>{const x=JSON.parse(fs.readFileSync("/tmp/f/xeber.json","utf8")),f="/tmp/f/"+M.FAYL;
try{execFileSync("curl",["-sfL","-A","Mozilla/5.0","--max-time","120",x.menbeVideo.url,"-o",f]);}catch{}
if(!fs.existsSync(f)||fs.statSync(f).size<10000){const m=await VK.tgEmbed("kulis_az/17639",{dir:"/tmp/f",log:()=>{},fetch});console.log("tgEmbed",Boolean(m));}
console.log("klip",fs.existsSync(f)?fs.statSync(f).size:0);})()'
file=$d/$(jq -r '.menbeVideo.file' $d/xeber.json)
ffprobe -v error -show_entries format=duration -of csv=p=0 "$file"
python3 -c "import sys,json; sys.path.insert(0,'.github/scripts'); import video_qrup as Q; print(json.dumps(Q.soz_vaxtlari(sys.argv[1])))" "$file" > $d/sozler.json
echo "sözlər: $(jq length $d/sozler.json); son 8: $(jq -c '.[-8:]' $d/sozler.json); ilk 4: $(jq -c '.[:4]' $d/sozler.json)"
jq --slurpfile s $d/sozler.json '.ses_qrup.sozler = $s[0]' $d/xeber.json > $d/giris.json
node .github/scripts/video-xeber.cjs $d/giris.json $d/sonra.mp4 2>&1 | grep -E "video:" | cut -c1-400
cp $d/video.mp4 /tmp/out/flora-evvel.mp4; cp $d/sonra.mp4 /tmp/out/flora-sonra.mp4 2>/dev/null; cp $d/giris.json /tmp/out/flora-xeber.json; cp $d/video.json /tmp/out/flora-evvel.json
[ -f $d/sonra.json ] && cp $d/sonra.json /tmp/out/flora-sonra-video.json
# Səs dalğası: bütöv video (əvvəl yuxarıda, sonra aşağıda) — sonluq kartında səs yoxdur.
for v in evvel sonra; do
  [ -f /tmp/out/flora-$v.mp4 ] && ffmpeg -v error -y -i /tmp/out/flora-$v.mp4 -filter_complex "[0:a]aformat=channel_layouts=mono,apad=whole_dur=30,atrim=0:30,showwavespic=s=1600x200:colors=0xF5A30A" -frames:v 1 /tmp/out/dalga-$v.png
done
[ -f /tmp/out/dalga-sonra.png ] && ffmpeg -v error -y -i /tmp/out/dalga-evvel.png -i /tmp/out/dalga-sonra.png -filter_complex vstack /tmp/out/flora-dalga.png
node -e 'const SR=require(require("path").resolve(".github/scripts/video-serhed.cjs"));const e=SR.enerji(process.argv[1],0,25.35),sm=SR.hamarla(e.db);const s=[...sm].sort((a,b)=>a-b);console.log("p90",s[Math.floor(0.9*(s.length-1))].toFixed(1));let o="";for(let i=0;i<sm.length;i+=10)o+=(i*0.02).toFixed(1)+":"+sm[i].toFixed(0)+" ";console.log(o);console.log(SR.setir(SR.serhed(e,JSON.parse(require("fs").readFileSync("/tmp/f/sozler.json","utf8")),[0,25.35]),[0,25.35]))' "$file"
node .github/olc/serhed-olc.cjs 2>&1 | tail -400
ls -la /tmp/out
