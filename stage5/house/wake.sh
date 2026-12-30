#!/bin/bash
# One invocation per automation. A repeated numbered step cannot run the next job.
set -euo pipefail
cd /opt/tallow
umask 077
test "$(id -u)" = 0
if [ "$1" != inside ]; then
  test "$#" = 1 || test "$#" = 2
  [[ "$1" =~ ^[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}$ ]]
  if [ "$#" = 1 ]; then set -- "$1" next; fi
  [[ "$2" =~ ^(all|next|[0-9])$ ]]
  exec unshare --mount --propagation private /bin/bash /opt/tallow/stage5/house/wake.sh inside "$1" "$2"
fi
shift
exec 9>/run/tallow-stage1.lock
flock -w 15 9
exec 8>/run/tallow-auth.lock
flock -n 8
bash stage2/isolate.sh >/dev/null
test "$(cat /proc/self/cgroup)" = '0::/sprite-workload'
view=$(mktemp -d /run/tallow-XXXXXXXX)
mount -t cgroup2 -o nosuid,nodev,noexec cgroup2 "$view"
parent="$view/sprite-workload"
supervisor="$parent/tallow-supervisor"
cleanup() {
  set +e
  if [ -d "$parent/tallow-worker" ]; then
    echo 1 > "$parent/tallow-worker/cgroup.kill"
    rmdir "$parent/tallow-worker"
  fi
  if [ -d "$supervisor" ]; then
    echo '-memory -pids' > "$parent/cgroup.subtree_control"
    for attempt in 1 2 3; do
      while read -r task; do
        echo "$task" > "$parent/cgroup.procs" || true
      done < "$supervisor/cgroup.procs"
      if rmdir "$supervisor" 2>/dev/null; then break; fi
      sleep 0.1
    done
    test ! -d "$supervisor" || exit 1
  fi
  umount "$view"
  rmdir "$view"
}
test -z "$(cat "$parent/cgroup.subtree_control")"
test ! -e "$supervisor" && test ! -e "$parent/tallow-worker"
trap cleanup EXIT
mkdir "$supervisor"
move_chain() {
  local task="$1"
  while [ "$task" -gt 1 ] && [ "$(cat /proc/"$task"/cgroup)" = "0::/sprite-workload" ]; do
    echo "$task" > "$supervisor/cgroup.procs"
    task=$(awk '/^PPid:/{print $2}' "/proc/$task/status")
  done
}
move_chain $$
# An automation has a different parent chain from the private service. Both
# belong in the supervisor leaf. Refuse every other concurrent workload.
if [ -s /run/tallow-house.pid ]; then
  read -r service < /run/tallow-house.pid
  if [[ "$service" =~ ^[1-9][0-9]*$ ]] && [ -r "/proc/$service/cmdline" ] &&
     [ "$(stat -c %u "/proc/$service")" = 0 ] &&
     grep -aqF 'stage5/house/server.ts' "/proc/$service/cmdline"; then
    move_chain "$service"
  fi
fi
if read -r other < "$parent/cgroup.procs"; then
  echo 'Concurrent workload. No jobs started.' >&2
  exit 1
fi
echo '+memory +pids' > "$parent/cgroup.subtree_control"
test -r "$parent/memory.current"
test -e "$parent/cgroup.kill"
bin/node --experimental-strip-types stage5/house/runner.ts "$parent" "$(du -sb /opt/tallow | cut -f1)" "$@"
