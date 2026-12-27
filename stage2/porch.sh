#!/bin/bash
# Launch in a private mount namespace as root. Never pass credentials.
set -euo pipefail
cd /opt/tallow
test "$(cat /proc/self/cgroup)" = '0::/sprite-workload'
exec 9>/run/tallow-porch.lock
flock -n 9
bash stage2/isolate.sh
install -d -o tallow-broker -g tallow-broker -m 700 porch-data
view=$(mktemp -d /run/tallow-XXXXXXXX)
trap 'umount "$view"; rmdir "$view"' EXIT
chmod 755 "$view"
mount -t cgroup2 -o ro,nosuid,nodev,noexec cgroup2 "$view"
cd porch-data
setpriv --reuid=tallow-broker --regid=tallow-broker --clear-groups --no-new-privs \
  --bounding-set=-all --inh-caps=-all --ambient-caps=-all -- env -i PATH=/usr/bin:/bin \
  ../bin/node --experimental-strip-types ../stage2/rehearse.ts "$view/sprite-workload" "$@"
