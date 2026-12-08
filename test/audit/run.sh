#!/usr/bin/env bash
# Auditors on two member relays measure each other and an applicant; the applicant goes down mid-way.
#   STRFRY_DIR=/path/to/built/strfry test/audit/run.sh
set -euo pipefail
RD="$(cd "$(dirname "$0")/../.." && pwd)"; SF="${STRFRY_DIR:?}"
T=$(mktemp -d); PIDS=()
trap 'for p in "${PIDS[@]}"; do kill -TERM $p 2>/dev/null || true; done; wait 2>/dev/null; rm -rf $T' EXIT
declare -A PORT=([a]=17811 [b]=17812 [e]=17813)
for n in a b e; do
  mkdir -p $T/$n/db
  node -e "
    const {generateSecretKey,getPublicKey}=require('$RD/node_modules/nostr-tools/lib/cjs/pure.js');
    const {bytesToHex}=require('$RD/node_modules/@noble/hashes/utils.js');
    const sk=generateSecretKey(); require('fs').writeFileSync('$T/$n/key', bytesToHex(sk)); require('fs').writeFileSync('$T/$n/pub', getPublicKey(sk));"
  sed -e "s|^\(\s*db = \).*|\1\"$T/$n/db/\"|" -e "s|^\(\s*port = \).*|\1${PORT[$n]}|" -e "s|^\(\s*nofiles = \).*|\10|" \
      -e "s|^\(\s*self = \).*|\1\"$(cat $T/$n/pub)\"|" $SF/strfry.conf > $T/$n/strfry.conf
  cat > $T/$n/rd.json <<J
{ "relayUrl": "ws://127.0.0.1:${PORT[$n]}/", "secretKeyFile": "$T/$n/key", "frequency": 10,
  "publishTo": ["ws://127.0.0.1:17811/", "ws://127.0.0.1:17812/"], "readFrom": ["ws://127.0.0.1:17811/", "ws://127.0.0.1:17812/"],
  "uses": { "accept": ["social"] }, "clusters": [{ "name": "jp-test", "peers": [] }],
  "audit": { "everySec": 2, "publishEverySec": 2, "stateFile": "$T/$n/audit.json" } }
J
  (cd $T/$n && exec $SF/strfry --config=strfry.conf relay > relay.log 2>&1) & PIDS+=($!); echo ${PIDS[-1]} > $T/$n/relay.pid
done
sleep 2
for n in a b e; do (cd $T/$n && exec node $RD/bin/reporter.js rd.json > reporter.log 2>&1) & PIDS+=($!); done
sleep 14
for n in a b; do (cd $T/$n && exec node $RD/bin/auditor.js rd.json > auditor.log 2>&1) & PIDS+=($!); done
node "$RD/test/audit/check.mjs" "$T"
