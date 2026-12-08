#!/usr/bin/env bash
# STRFRY_DIR=/path/to/built/strfry test/console/run.sh
set -euo pipefail
RD="$(cd "$(dirname "$0")/../.." && pwd)"; SF="${STRFRY_DIR:?}"
T=$(mktemp -d); PIDS=()
trap 'for p in "${PIDS[@]}"; do kill -TERM $p 2>/dev/null || true; done; rm -rf $T' EXIT
for p in 17801 17802 17803; do
  mkdir -p $T/$p/db
  sed -e "s|^\(\s*db = \).*|\1\"$T/$p/db/\"|" -e "s|^\(\s*port = \).*|\1$p|" -e "s|^\(\s*nofiles = \).*|\10|" $SF/strfry.conf > $T/$p/strfry.conf
  (cd $T/$p && exec $SF/strfry --config=strfry.conf relay > relay.log 2>&1) & PIDS+=($!)
done
sleep 2
node "$RD/test/console/e2e.mjs" ws://127.0.0.1:17801/ ws://127.0.0.1:17802/ ws://127.0.0.1:17803/ wss://e.example/
