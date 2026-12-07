#!/usr/bin/env bash
# rd-setup end to end: set up a fresh relay with rd-setup only, publish once, verify against NIP-11 self.
#   STRFRY_DIR=/path/to/strfry test/setup/run.sh
set -e
RD="$(cd "$(dirname "$0")/../.." && pwd)"
SF="${STRFRY_DIR:?set STRFRY_DIR to a built strfry source tree}"
T=$(mktemp -d); mkdir $T/db
cd $RD
node bin/setup.js --dir $T/rd --yes --relay-url ws://127.0.0.1:17791 --software strfry --metrics-url http://127.0.0.1:17791/metrics --country JP > $T/setup.out
PK=$(grep -m1 -E "^  [0-9a-f]{64}$" $T/setup.out | tr -d ' ')
echo "pk $PK"
sed -e "s|^\(\s*db = \).*|\1\"$T/db/\"|" -e "s|^\(\s*port = \).*|\117791|" -e "s|^\(\s*nofiles = \).*|\10|" -e "s|^\(\s*self = \).*|\1\"$PK\"|" $SF/strfry.conf > $T/strfry.conf
( cd $T && exec $SF/strfry --config=strfry.conf relay > relay.log 2>&1 ) &
SP=$!; trap "kill -TERM $SP 2>/dev/null; rm -rf $T" EXIT
sleep 2
python3 -c "import json,sys; p=sys.argv[1]; c=json.load(open(p)); c['publishTo']=[c['relayUrl']]; json.dump(c,open(p,'w'))" $T/rd/config.json
node bin/reporter.js $T/rd/config.json --once 2>&1 | tail -4; grep -i "self\|error" $T/relay.log | tail -3
node --input-type=module -e "
const {query}=await import('$RD/src/net.js'); const {verifyOperatorReport,fetchNip11}=await import('$RD/src/report.js');
const e=(await query(['ws://127.0.0.1:17791/'],{kinds:[30166]}))[0]; const v=await verifyOperatorReport(e,fetchNip11);
console.log('verified', v.ok, JSON.stringify(v.report?.acceptCountries ?? v.reason)); process.exit(0)"

