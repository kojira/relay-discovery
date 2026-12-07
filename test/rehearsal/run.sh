#!/usr/bin/env bash
# Rehearsal of the r+x cluster with the same process layout as production:
#   R: relay + existing federation router (pulls everything from F) + cluster router
#   X: relay + `strfry stream R --dir down` (pulls everything from R)  + cluster router
#   F: a third relay standing in for an existing federation upstream
# Each cluster router is a separate process with its own config, owned by cluster-agent;
# the federation router and the stream are not touched.
#   STRFRY=/path/to/strfry STRFRY_CONF=/path/to/strfry.conf test/rehearsal/run.sh
set -euo pipefail
RD="$(cd "$(dirname "$0")/../.." && pwd)"
STRFRY="${STRFRY:?}"; CONF_TEMPLATE="${STRFRY_CONF:?}"
T="$(mktemp -d "${TMPDIR:-/tmp}/rd-rehearsal.XXXXXX")"
PIDS=()
cleanup() { for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null || true; done; wait 2>/dev/null || true; }
trap cleanup EXIT
declare -A PORT=([r]=17781 [x]=17782 [f]=17783)
url() { echo "ws://127.0.0.1:${PORT[$1]}/"; }
bg() { local dir=$1 log=$2; shift 2; (cd "$dir" && exec "$@" >>"$log" 2>&1) & PIDS+=($!); }
for n in r x f; do
  mkdir -p "$T/$n/db"
  node -e "
    const {generateSecretKey,getPublicKey}=require('$RD/node_modules/nostr-tools/lib/cjs/pure.js');
    const {bytesToHex}=require('$RD/node_modules/@noble/hashes/utils.js');
    const sk=generateSecretKey(); const fs=require('fs');
    fs.writeFileSync('$T/$n/key', bytesToHex(sk)); fs.writeFileSync('$T/$n/pub', getPublicKey(sk));"
  sed -e "s|^\(\s*db = \).*|\1\"$T/$n/db/\"|" -e "s|^\(\s*port = \).*|\1${PORT[$n]}|" \
      -e "s|^\(\s*self = \).*|\1\"$(cat "$T/$n/pub")\"|" -e "s|^\(\s*nofiles = \).*|\10|" \
      "$CONF_TEMPLATE" > "$T/$n/strfry.conf"
  printf '# test banlist\n' > "$T/$n/banlist.txt"
done
cfg() { # name peer
  cat > "$T/$1/rd.json" <<J
{
  "relayUrl": "$(url "$1")", "secretKeyFile": "$T/$1/key", "frequency": 10,
  "publishTo": ["$(url r)","$(url x)"], "readFrom": ["$(url r)","$(url x)"],
  "load": { "source": { "type": "strfry", "metricsUrl": "http://127.0.0.1:${PORT[$1]}/metrics" },
            "caps": { "maxEventsPerSec": 50 }, "sampleEverySec": 2, "windowSec": 60 },
  "limits": [{ "scope": "pubkey", "events": 300, "seconds": 180 }],
  "uses": { "accept": ["social","dm","signaling","bulk"], "refuse": [] }, "acceptCountries": [], "nips": [1, 11, 77],
  "clusters": [{ "name": "kojira", "peers": ["$(url "$2")"] }],
  "cluster": { "checkEverySec": 5 },
  "strfry": { "routerConfig": "$T/$1/cluster-router.conf", "pluginCmd": "$RD/bin/cluster-filter.js --config $T/$1/rd.json",
              "strfryBin": "$STRFRY", "strfryConfig": "$T/$1/strfry.conf", "syncEverySec": 3600 },
  "filter": { "banlistFile": "$T/$1/banlist.txt", "authorLimit": { "events": 300, "seconds": 180 }, "maxEventBytes": 262144, "maxTags": 2000 }
}
J
  printf 'connectionTimeout = 20\nstreams {\n}\n' > "$T/$1/cluster-router.conf"
}
cfg r x; cfg x r
# R's existing federation router: pull everything from F
printf 'connectionTimeout = 20\nstreams {\n  pull_in {\n    dir = "down"\n    urls = [ "%s" ]\n  }\n}\n' "$(url f)" > "$T/r/federation.conf"
for n in r x f; do bg "$T/$n" relay.log "$STRFRY" --config=strfry.conf relay; done
sleep 2
bg "$T/r" federation.log "$STRFRY" --config=strfry.conf router federation.conf
bg "$T/x" stream.log "$STRFRY" --config=strfry.conf stream "$(url r)" --dir down
for n in r x; do
  bg "$T/$n" reporter.log node "$RD/bin/reporter.js" rd.json
  bg "$T/$n" cluster-router.log "$STRFRY" --config=strfry.conf router cluster-router.conf
  bg "$T/$n" agent.log node "$RD/bin/cluster-agent.js" rd.json
done
echo "started in $T"
node "$RD/test/rehearsal/check.mjs" "$T"
