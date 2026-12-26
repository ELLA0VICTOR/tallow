#!/bin/bash
# Run only on the newly created, limit-checked rehearsal house.
set -euo pipefail
test "$(id -u)" = 0
cd /opt/tallow
test -x /usr/bin/python3
test -x /usr/bin/setpriv
install -d -m 755 bin
install -d -m 700 data
if ! id worker >/dev/null 2>&1; then
  useradd --system --user-group --no-create-home --shell /usr/sbin/nologin worker
fi
test "$(id -u worker)" -ne 0
test "$(id -Gn worker)" = worker
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
cd "$tmp"
curl -fsS --max-time 90 -o node.tar.xz https://nodejs.org/dist/v22.24.0/node-v22.24.0-linux-x64.tar.xz
echo 'd97f6cf3dcda8aac8401ffc168b0e6b6debb387a10816752e40e4bc88de33fa2  node.tar.xz' | sha256sum -c -
tar -xJf node.tar.xz node-v22.24.0-linux-x64/bin/node
install -m 755 node-v22.24.0-linux-x64/bin/node /opt/tallow/bin/node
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
/opt/tallow/bin/node --version
/opt/tallow/bin/ffmpeg -version | head -1
date -u +%FT%TZ
