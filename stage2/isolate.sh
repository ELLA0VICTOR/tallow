#!/bin/bash
# Run as root at startup. No change to any other account's network.
set -euo pipefail
test "$(id -u)" = 0
for user in worker tallow-broker; do
  if ! id "$user" >/dev/null 2>&1; then
    useradd --system --user-group --no-create-home --shell /usr/sbin/nologin "$user"
  fi
  test "$(id -u "$user")" -ne 0
  test "$(id -Gn "$user")" = "$user"
  test "$(getent passwd "$user" | cut -d: -f7)" = /usr/sbin/nologin
done
uid=$(id -u worker)
test "$uid" != "$(id -u tallow-broker)"
# Also deny routed traffic from this UID outside the launcher's private
# network namespace. Kernel policy rules need reinstalling after cold starts.
for family in -4 -6; do
  rule() { ip "$family" rule show | grep -E "^101:.*uidrange ${uid}-${uid} .*prohibit"; }
  if ! rule >/dev/null; then
    ip "$family" rule add priority 101 uidrange "$uid-$uid" prohibit
  fi
  rule
done
test -x /usr/bin/unshare
unshare --net -- /bin/true
echo "Worker network policy ready"
