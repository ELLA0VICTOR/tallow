#!/bin/bash
# Run after the guarded limit read, from /opt/tallow as root.
set -euo pipefail
test "$(id -u)" = 0
test -x bin/node
case "$1" in
 house) extra=(poppler-utils tesseract-ocr tesseract-ocr-eng python3-venv);;
 porch) extra=();;
 *) exit 2;;
esac
bash stage2/isolate.sh
install -d -m700 data data/input
if [ ! -x bin/ffmpeg ]; then
 (
 tmp=$(mktemp -d)
 trap 'rm -rf -- "$tmp"' EXIT
 cd "$tmp"
curl -fsS --max-time 90 -o ffmpeg.whl https://files.pythonhosted.org/packages/5d/14/3b70aad546d18016d41ab45f41046ea0ab857a9b353fdf12f3f07a7a6f15/imageio_ffmpeg-0.8.2-py3-none-manylinux_2_28_x86_64.whl
echo '4749aa8d7c46c0c194373e97d0dba0b8cee66cd1c4fcea84a91ac37d46f79dc1  ffmpeg.whl' | sha256sum -c -
/usr/bin/python3 - <<'PY'
import zipfile, shutil
with zipfile.ZipFile("ffmpeg.whl") as wheel:
    binary, = [n for n in wheel.namelist() if n.startswith("imageio_ffmpeg/binaries/ffmpeg-")]
    with wheel.open(binary) as src, open("/opt/tallow/bin/ffmpeg", "wb") as dst:
        shutil.copyfileobj(src, dst)
PY
chmod 755 /opt/tallow/bin/ffmpeg

 )
fi
export DEBIAN_FRONTEND=noninteractive
apt-get -qq update
apt-get -qq install --no-install-recommends -y fonts-dejavu-core fontconfig "${extra[@]}"
if [ "$1" = house ]; then
 /usr/bin/python3 -m venv venv
 venv/bin/python -m pip install --no-cache-dir pypdf pillow openpyxl reportlab
else
 install -d -o tallow-broker -g tallow-broker -m700 porch-data
fi
