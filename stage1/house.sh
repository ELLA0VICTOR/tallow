#!/bin/bash
# Run through sudo unshare --mount --propagation private. The normal mount
# shows only sprite-system. Keep all jobs under Fly's sprite-workload.
set -euo pipefail
cd /opt/tallow
test "$(id -u)" = 0
test "$(cat /proc/self/cgroup)" = '0::/sprite-workload'
exec 9>/run/tallow-stage1.lock
flock -n 9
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
      mapfile -t tasks < "$supervisor/cgroup.procs"
      for task in "${tasks[@]}"; do
        echo "$task" > "$parent/cgroup.procs" || true
      done
      if rmdir "$supervisor" 2>/dev/null; then break; fi
      sleep 0.1
    done
    if test -d "$supervisor"; then echo "Supervisor cleanup failed" >&2; exit 1; fi
  fi
  umount "$view"
  rmdir "$view"
}
test -z "$(cat "$parent/cgroup.subtree_control")"
test ! -e "$supervisor" && test ! -e "$parent/tallow-worker" || exit 1
trap cleanup EXIT
# Controllers require a leaf for the supervisor. Only move this exec and
# its ancestors. Stop if another workload is running in the same domain.
mkdir "$supervisor"
task=$$
while [ "$task" -gt 1 ] && [ "$(cat /proc/"$task"/cgroup)" = "0::/sprite-workload" ]; do
  echo "$task" > "$supervisor/cgroup.procs"
  task=$(awk '/^PPid:/{print $2}' "/proc/$task/status")
done
if read -r other < "$parent/cgroup.procs"; then
  echo "Additional process in workload, refusing concurrent run" >&2
  exit 1
fi
echo '+memory +pids' > "$parent/cgroup.subtree_control"
test -r "$parent/memory.current"
test -e "$parent/cgroup.kill"
if [ "$1" = check ]; then
  echo "Workload counters and controllers ready"
  exit 0
fi
if [ "$1" = real ]; then
  shift
  if [ "$1" = house ]; then
    exec 8>/run/tallow-auth.lock
    flock -n 8
  fi
  bin/node --experimental-strip-types stage4/real.ts "$parent" "$(du -sb /opt/tallow | cut -f1)" "$@"
elif [ "$1" = core ]; then
  shift
  bin/node --experimental-strip-types stage3/core.ts "$parent" "$(du -sb /opt/tallow | cut -f1)" "$@"
elif [ "$1" = stage3 ]; then
  shift
  bin/node --experimental-strip-types stage3/house.ts "$parent" "$(du -sb /opt/tallow | cut -f1)" "$@"
else
  bin/node --experimental-strip-types stage1/house.ts "$parent" "$1" "$(du -sb /opt/tallow | cut -f1)" "${2:-stage1}"
fi
