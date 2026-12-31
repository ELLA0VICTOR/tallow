#!/bin/bash
# Private service only. All routes also require a signed, non-replayed request.
set -euo pipefail
cd /opt/tallow
umask 077
if test "$(id -u)" != 0; then
  exec sudo -n /bin/bash /opt/tallow/stage5/house/start.sh
fi
test -s door.pub
test "$(stat -c %u door.pub)" = 0
test -x bin/node
install -d -m 700 data data/results
bash stage2/isolate.sh >/dev/null
# Only recover a running job if its separate supervisor has exited. Never
# interrupt an automation already running as the service is started.
flock -n -E 42 /run/tallow-stage1.lock bin/node --experimental-strip-types --input-type=module -e '
  import { Plans } from "./stage5/house/store.ts"
  import { randomUUID } from "node:crypto"
  for(const live of [false,true]){
  const p=new Plans(live?"data/real.sqlite":undefined)
  p.recover(randomUUID(),0)
  p.sync(live?"data/real.jsonl":"data/house5.jsonl")
  p.db.close()
  }
' || test "$?" = 42
exec bin/node --experimental-strip-types stage5/house/server.ts
