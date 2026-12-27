#!/bin/bash
set -euo pipefail
cd /opt/tallow
test "$(id -u)" = 0
exec 8>/run/tallow-auth.lock
flock -n 8
home=/opt/tallow/identity
test ! -L "$home" && test ! -L "$home/auth.json"
test "$(stat -c %U:%a "$home")" = tallow-broker:700
test "$(stat -c %U:%a "$home/auth.json")" = tallow-broker:600
test -s "$home/auth.json"
echo 'Owner tallow-broker, directory 700, file 600'
umask 077
as_broker() {
  setpriv --reuid=tallow-broker --regid=tallow-broker --clear-groups --no-new-privs env -i HOME="$home" CODEX_HOME="$home" PATH=/opt/tallow/bin:/usr/bin:/bin RUST_LOG=off "$@"
}
if [ "$1" = verify ]; then
  as_broker /opt/tallow/bin/node --experimental-strip-types /opt/tallow/broker-login.ts verify
  exit
fi
test "$1" = isolate
as_broker /opt/s2-default/bin/codex login status >/dev/null 2>&1
echo 'Broker login confirmed'
sudo -n -u worker env -i HOME=/nonexistent PATH=/usr/bin:/bin bash -se -- "$home" <<'WORKER'
set -euo pipefail
test "$(id -un)" = worker
test ! -r "$1/auth.json" && test ! -x "$1"
if ( : < "$1/auth.json" ) 2>/dev/null; then exit 1; fi
echo 'Worker open denied'
if sudo -n -u tallow-broker /usr/bin/true >/dev/null 2>&1; then exit 1; fi
if msg=$(timeout 10 /opt/s2-default/bin/codex login status 2>&1); then exit 1; fi
grep -qi 'not logged in' <<< "$msg"
if CODEX_HOME="$1" timeout 10 /opt/s2-default/bin/codex login status >/dev/null 2>&1; then exit 1; fi
echo 'Worker has no login and cannot run as broker or use broker home'
WORKER
# A signed-in process is live while worker checks the process view.
python3 -I stage3/signed-audit.py
python3 -I stage2/audit.py signed
