#!/bin/bash
# Local WSL smoke test, using private mounts for a temporary worker identity.
set -eu
if [ "${1:-}" != inside ]; then
  exec unshare --mount --propagation private -- bash "$0" inside
fi
test "$(id -u)" = 0
if getent passwd worker || getent group worker || getent passwd 60023 || getent group 60023; then
  echo "Temporary worker identity unavailable" >&2
  exit 1
fi
tmp=$(mktemp -d)
group=$(mktemp -d /sys/fs/cgroup/tallow-test-XXXXXXXX)
trap 'rmdir "$group"; rm -rf -- "$tmp"' EXIT
chmod 711 "$tmp"
cp /etc/passwd /etc/group "$tmp"
echo "worker:x:60023:60023::/nonexistent:/usr/sbin/nologin" >> "$tmp/passwd"
echo "worker:x:60023:" >> "$tmp/group"
mount --bind "$tmp/passwd" /etc/passwd
mount --bind "$tmp/group" /etc/group
install -d -o worker -g worker -m 700 "$tmp/work"
bash -c 'echo "$$" > "$1/cgroup.procs"; exec node --experimental-strip-types tests/linux-smoke.ts "$2/test.sqlite" "$1" "$2/work"' smoke "$group" "$tmp"
