#!/usr/bin/env bash
# Android tətbiqinin (TWA) açılışını emulyatorda ölçür: tətbiq → Chrome → https://8ulduz.az.
# CI (.github/workflows/android.yml, «Emulyatorda açılış») çağırır: bash android/tools/acilis-olcu.sh <apk> <qovluq>
# Rəqəmlər yönləndiricidir (emulyator, CI şəbəkəsi), müqayisə üçün eyni işin içində baxın. Ölçü düşsə də iş düşmür.
set -u
APK="$1"
OUT="${2:-acilis}"
mkdir -p "$OUT"
REPORT="$OUT/acilis.md"
APP=az.ulduz8.app
LAUNCH="$APP/com.google.androidbrowserhelper.trusted.LauncherActivity"
CHROME=com.android.chrome

adb install -r "$APK" > /dev/null || { echo "APK quraşdırılmadı" > "$REPORT"; exit 0; }
if ! adb shell pm list packages | grep -q "package:$CHROME"; then
  echo "Emulyatorda Chrome yoxdur: ölçü yoxdur." > "$REPORT"
  exit 0
fi
# Chrome-un ilk açılış pəncərəsi (FRE) ölçünü örtməsin.
adb root > /dev/null 2>&1; sleep 2
adb shell "echo '_ --disable-fre --no-default-browser-check --no-first-run' > /data/local/tmp/chrome-command-line"
adb shell am set-debug-app --persistent "$CHROME" > /dev/null 2>&1
adb shell pm grant "$APP" android.permission.POST_NOTIFICATIONS > /dev/null 2>&1

# Bir açılış: $1 ad, $2 «soyuq» (Chrome da dayandırılır) / «isti» (Chrome işləyir), $3 əlavə am start parametrləri.
run() {
  local name="$1" mode="$2"; shift 2
  adb shell am force-stop "$APP"
  [ "$mode" = soyuq ] && adb shell am force-stop "$CHROME"
  sleep 1
  adb logcat -c
  adb shell am start -W "$@" > "$OUT/$name-start.txt" 2>&1
  sleep 10
  adb logcat -d -v brief ActivityTaskManager:I '*:S' > "$OUT/$name-log.txt" 2>&1
  adb exec-out screencap -p > "$OUT/$name.png" 2>/dev/null
  local total chrome top
  total=$(sed -n 's/^TotalTime: *//p' "$OUT/$name-start.txt" | head -1)
  # «Displayed com.android.chrome/...CustomTabActivity ...: +1s234ms» — Chrome pəncərəsinin ilk kadrı (açılış şəkli ilə).
  chrome=$(grep -m1 "Displayed $CHROME/" "$OUT/$name-log.txt" | sed -n 's/.*: +\([0-9smh]*\).*/\1/p')
  top=$(adb shell dumpsys activity activities | grep -m1 -E "topResumedActivity|mResumedActivity" | grep -o "[a-z.]*/[A-Za-z0-9_.]*" | head -1)
  echo "| $name | $mode | ${total:-—} ms | ${chrome:-—} | ${top:-—} |" >> "$REPORT"
}

{
  echo "### Android açılışı (emulyator, API $(adb shell getprop ro.build.version.sdk | tr -d '\r'), Chrome $(adb shell dumpsys package $CHROME | sed -n 's/.*versionName=//p' | head -1 | tr -d '\r'))"
  echo
  echo "TotalTime: tətbiqin \`am start -W\` vaxtı. Chrome kadrı: Chrome-un TWA pəncərəsinin ilk kadrı (logcat «Displayed»). Ekran şəkilləri artefaktdadır (10 s sonra)."
  echo
  echo "| Açılış | Hal | TotalTime | Chrome kadrı | Öndəki pəncərə |"
  echo "|---|---|---|---|---|"
} > "$REPORT"

run ilk soyuq -n "$LAUNCH"
for i in 1 2 3; do run "soyuq-$i" soyuq -n "$LAUNCH"; done
for i in 1 2; do run "isti-$i" isti -n "$LAUNCH"; done
# Paylaşım/bildiriş keçidi: xəbər birbaşa açılır (sayt xəbəri lentdən və ya arxivdən tapır).
run kecid soyuq -a android.intent.action.VIEW -d "https://8ulduz.az/#/xeber/olcu" "$APP"
# Saytın paylaşım keçidi (www.8ulduz.az/<id>?h=): tətbiq onu yönləndirməsiz 8ulduz.az/#/xeber/<id>-ə çevirməlidir (ShareLink).
ID=$(curl -s --max-time 10 "https://8ulduz.az/data/latest.json" | grep -o '"id": *"[0-9a-f]\{16\}"' | head -1 | grep -o '[0-9a-f]\{16\}')
if [ -n "$ID" ]; then
  run paylasim soyuq -a android.intent.action.VIEW -d "https://www.8ulduz.az/$ID?h=$(date -u +%y%m%d%H)" "$APP"
  if grep -q "pkg=com.android.chrome.*dat=https://8ulduz.az/\|dat=https://8ulduz.az/.*pkg=com.android.chrome" "$OUT/paylasim-log.txt"; then
    echo >> "$REPORT"; echo "Paylaşım keçidi Chrome-a **8ulduz.az** ünvanı ilə getdi (www yönləndirməsi yoxdur)." >> "$REPORT"
  else
    echo >> "$REPORT"; echo "Paylaşım keçidi Chrome-a 8ulduz.az ilə getmədi: $(grep -o 'dat=[^ ]*' "$OUT/paylasim-log.txt" | head -2 | tr '\n' ' ')" >> "$REPORT"
  fi
fi
cat "$REPORT"
