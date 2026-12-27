#!/bin/bash
set -euo pipefail
cd /opt/tallow
bash stage2/isolate.sh
for action in recall rawFetch; do
  reply=$(unshare --net -- setpriv --reuid=worker --regid=worker --clear-groups \
    --no-new-privs --bounding-set=-all --inh-caps=-all --ambient-caps=-all -- \
    /usr/bin/printf '%s\n' "$action" |
    setpriv --reuid=tallow-broker --regid=tallow-broker --clear-groups \
    --no-new-privs --bounding-set=-all --inh-caps=-all --ambient-caps=-all -- \
    env -i PATH=/usr/bin:/bin bin/node --experimental-strip-types stage2/broker.ts --probe)
  echo "$action $reply"
  if [ "$action" = recall ]; then
    test "$reply" = '{"status":200,"matched":true}'
  else
    test "$reply" = '{"status":403,"matched":false}'
  fi
done
