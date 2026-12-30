#!/bin/bash
# Run via sudo -n unshare --mount --propagation private -- bash .../launch.sh
# Stdin and stdout are reserved for the service. Keep diagnostics off stdout.
set -euo pipefail
umask 077
cd /opt/tallow
test "$(id -u)" = 0
test "$(cat /proc/self/cgroup)" = '0::/sprite-workload'
exec 9>/run/tallow-stage1.lock
flock -n 9
bash stage2/isolate.sh >/dev/null
view=$(mktemp -d /run/tallow-XXXXXXXX)
mount -t cgroup2 -o nosuid,nodev,noexec cgroup2 "$view"
parent="$view/sprite-workload"
supervisor="$parent/tallow-supervisor"
cleanup(){
  set +e
  if [ -d "$parent/tallow-worker" ]; then
    echo 1 > "$parent/tallow-worker/cgroup.kill"
    rmdir "$parent/tallow-worker"
  fi
  if [ -d "$supervisor" ]; then
    echo '-memory -pids' > "$parent/cgroup.subtree_control"
    for attempt in 1 2 3; do
      mapfile -t tasks < "$supervisor/cgroup.procs"
      for task in "${tasks[@]}"; do
        echo "$task" > "$parent/cgroup.procs" || true
      done
      if rmdir "$supervisor" 2>/dev/null; then break; fi
      sleep 0.1
    done
    if [ -d "$supervisor" ]; then echo "Supervisor cleanup failed" >&2; exit 1; fi
  fi
  umount "$view"
  rmdir "$view"
}
test -z "$(cat "$parent/cgroup.subtree_control")"
test ! -e "$supervisor" && test ! -e "$parent/tallow-worker"
trap cleanup EXIT
mkdir "$supervisor"
task=$$
while [ "$task" -gt 1 ] && [ "$(cat /proc/"$task"/cgroup)" = '0::/sprite-workload' ]; do
  echo "$task" > "$supervisor/cgroup.procs"
  task=$(awk '/^PPid:/{print $2}' "/proc/$task/status")
done
if read -r other < "$parent/cgroup.procs"; then
  echo "Additional process in workload, refusing concurrent run" >&2
  exit 1
fi
echo '+memory +pids' > "$parent/cgroup.subtree_control"
test -r "$parent/memory.current" && test -w "$parent/cgroup.kill"
export TALLOW_PARENT="$parent"
TALLOW_SIZE=$(du -sb /opt/tallow | cut -f1)
export TALLOW_SIZE
bin/node --experimental-strip-types stage5/porch/stdio.ts
