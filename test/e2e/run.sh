#!/usr/bin/env bash
# End-to-end test with four local strfry relays (a, b, c, d).
#   STRFRY=/path/to/strfry test/e2e/run.sh
# Starts everything under a temp dir, runs the scenarios, stops what it started.
set -euo pipefail
RD="$(cd "$(dirname "$0")/../.." && pwd)"
STRFRY="${STRFRY:?set STRFRY to a strfry binary}"
T="$(mktemp -d "${TMPDIR:-/tmp}/rd-e2e.XXXXXX")"
PIDS=()
cleanup() { for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null || true; done; wait 2>/dev/null || true; }
trap cleanup EXIT
declare -A PORT=([a]=17771 [b]=17772 [c]=17773 [d]=17774)
url() { echo "ws://127.0.0.1:${PORT[$1]}/"; }
bg() { local dir=$1 log=$2; shift 2; (cd "$dir" && exec "$@" >>"$log" 2>&1) & PIDS+=($!); }

# strfry.conf template from the strfry source tree next to the binary, or the one given
CONF_TEMPLATE="${STRFRY_CONF:-$(dirname "$STRFRY")/strfry.conf}"
for n in a b c d; do
  mkdir -p "$T/$n/db"
  node -e "
    const {generateSecretKey,getPublicKey}=require('$RD/node_modules/nostr-tools/lib/cjs/pure.js');
    const {bytesToHex}=require('$RD/node_modules/@noble/hashes/utils.js');
    const sk=generateSecretKey(); const fs=require('fs');
    fs.writeFileSync('$T/$n/key', bytesToHex(sk)); fs.writeFileSync('$T/$n/pub', getPublicKey(sk));"
  sed -e "s|^\(\s*db = \).*|\1\"$T/$n/db/\"|" -e "s|^\(\s*port = \).*|\1${PORT[$n]}|" \
      -e "s|^\(\s*self = \).*|\1\"$(cat "$T/$n/pub")\"|" -e "s|^\(\s*nofiles = \).*|\10|" \
      "$CONF_TEMPLATE" > "$T/$n/strfry.conf"
  : > "$T/$n/banlist.txt"
done

# peers: a,b,c form a triangle; a also names a relay that does not exist (one-sided)
write_cfg() { # name peers...
  local n=$1; shift
  local peers="[]"
  if [ $# -gt 0 ]; then peers=$(printf '"%s",' "$@"); peers="[${peers%,}]"; fi
  cat > "$T/$n/rd.json" <<EOF
{
  "relayUrl": "$(url "$n")", "secretKeyFile": "$T/$n/key", "frequency": 10,
  "publishTo": ["$(url "$n")"],
  "readFrom": ["$(url a)","$(url b)","$(url c)","$(url d)"],
  "load": { "source": { "type": "strfry", "metricsUrl": "http://127.0.0.1:${PORT[$n]}/metrics" },
            "caps": { "maxConnections": 1000, "maxEventsPerSec": 100 }, "sampleEverySec": 2, "windowSec": 60 },
  "limits": [{ "scope": "pubkey", "events": 300, "seconds": 180 }],
  "uses": { "accept": ["social", "signaling"], "refuse": ["bulk"] },
  "acceptCountries": ["JP"], "nips": [1, 11, 77],
  "clusters": [{ "name": "jp-test", "peers": $peers }],
  "cluster": { "checkEverySec": 5 },
  "strfry": { "routerConfig": "$T/$n/router.conf", "pluginCmd": "$RD/bin/cluster-filter.js --config $T/$n/rd.json",
              "strfryBin": "$STRFRY", "strfryConfig": "$T/$n/strfry.conf", "syncEverySec": 3600 },
  "filter": { "banlistFile": "$T/$n/banlist.txt", "authorLimit": { "events": 5, "seconds": 60 } }
}
EOF
}
write_cfg a "$(url b)" "$(url c)" "ws://127.0.0.1:17779/"
write_cfg b "$(url a)" "$(url c)"
write_cfg c "$(url a)" "$(url b)"
write_cfg d # no peers yet

for n in a b c d; do
  printf 'connectionTimeout = 20\nstreams {\n}\n' > "$T/$n/router.conf"
  bg "$T/$n" relay.log "$STRFRY" --config=strfry.conf relay
done
sleep 2
for n in a b c d; do
  bg "$T/$n" reporter.log node "$RD/bin/reporter.js" rd.json
  bg "$T/$n" router.log "$STRFRY" --config=strfry.conf router router.conf
  echo "${PIDS[-1]}" > "$T/$n/router.pid"
  bg "$T/$n" agent.log node "$RD/bin/cluster-agent.js" rd.json
done
echo "relays and agents started in $T"
node "$RD/test/e2e/scenarios.mjs" "$T"
