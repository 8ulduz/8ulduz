#!/usr/bin/env bash
# root@46.101.59.30 üzərində video v2 demonunu qurur və ya yeniləyir. Sirlər bu skriptdə yoxdur.
# Mühit faylı /etc/8ulduz-video.env ayrıca yazılır (600, root).
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "root lazımdır"; exit 1; }
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ffmpeg fonts-dejavu-core python3 python3-venv git ca-certificates curl >/dev/null
if ! command -v node >/dev/null 2>&1 || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 18 ? 0 : 1)'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y -qq nodejs >/dev/null
fi
DIR=/opt/8ulduz-video
if [ ! -d "$DIR/.git" ]; then git clone --depth 1 https://github.com/8ulduz/8ulduz.git "$DIR"; fi
git -C "$DIR" fetch --depth 1 origin main
git -C "$DIR" checkout -f FETCH_HEAD
python3 -m venv "$DIR/.venv"
"$DIR/.venv/bin/pip" install -q --upgrade pip
"$DIR/.venv/bin/pip" install -q --only-binary=:all: "opencv-python-headless>=4.10,<5" numpy
"$DIR/.venv/bin/pip" install -q faster-whisper || echo "!! altyazı paketi qurulmadı; xarici nitq bu dövrədə keçiləcək"
install -d -m 0750 /var/lib/8ulduz-video /var/lib/8ulduz-video/out
install -m 0644 "$DIR/.github/video-demon/8ulduz-video.service" /etc/systemd/system/8ulduz-video.service
systemctl daemon-reload
systemctl enable --now 8ulduz-video
systemctl restart 8ulduz-video
systemctl is-active --quiet 8ulduz-video
echo "8ulduz-video işləyir"
