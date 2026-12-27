#!/bin/bash
# Check the worker itself, independent of the gateway probe.
set -euo pipefail
test "$(id -u)" = 0
cd /
private=$(mktemp -d /dev/shm/tallow-identity-XXXXXXXX)
trap 'rm -f -- "$private/auth.json"; rmdir -- "$private"' EXIT
chown nobody:nogroup "$private"
# Non-secret permission canary under exactly the device flow's UID and mode.
touch "$private/auth.json"
chown nobody:nogroup "$private/auth.json"
chmod 600 "$private/auth.json"
sudo -n -u worker env -i HOME=/nonexistent PATH=/usr/bin:/bin bash -se -- "$private" <<'WORKER'
set -euo pipefail
test "$(id -un)" = worker
test ! -r "$1/auth.json"
test ! -r /root/.codex/auth.json
test ! -r /home/sprite/.codex/auth.json
test ! -r /home/worker/.codex/auth.json
echo "Worker cannot read the identity canary or a Codex auth file"
test ! -r /proc/1/environ
echo "Other UID process environment blocked"
if [ -x /opt/s2-default/bin/codex ]; then
  if msg=$(timeout 10 /opt/s2-default/bin/codex login status 2>&1); then
    echo "Unexpected worker sign-in"; exit 1
  fi
  if grep -qi 'not logged in' <<< "$msg"; then
    echo "Codex login status: not logged in"
  else
    echo "Could not confirm Codex login status"; exit 1
  fi
else
  echo "No executable Codex for worker"
fi
WORKER
