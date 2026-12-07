// Read the operator reports of r, x and n from public relays and verify them
// as a client would. Usage: node tools/check-live.mjs [relay-to-read ...]
import { query } from '../src/net.js';
import { KIND_DISCOVERY, verifyOperatorReport, fetchNip11 } from '../src/report.js';
import { chooseRelays } from '../src/select.js';

const read = process.argv.slice(2);
const sources = read.length ? read : ['wss://yabu.me/', 'wss://nos.lol/', 'wss://r.kojira.io/', 'wss://x.kojira.io/', 'wss://n.kojira.io/'];
const targets = ['wss://r.kojira.io/', 'wss://x.kojira.io/', 'wss://n.kojira.io/'];
const now = Math.floor(Date.now() / 1000);
const reports = [];
for (const src of sources) {
  const evs = await query([src], { kinds: [KIND_DISCOVERY], '#d': targets });
  const line = [];
  for (const t of targets) {
    const mine = evs.filter((e) => e.tags.some((x) => x[0] === 'd' && x[1] === t)).sort((a, b) => b.created_at - a.created_at);
    let ok = 'none';
    for (const e of mine) {
      const v = await verifyOperatorReport(e, fetchNip11);
      if (v.ok) { ok = `ok load=${v.report.load} age=${now - e.created_at}s`; if (src === sources[0]) reports.push(v.report); break; }
      ok = `not verified (${v.reason})`;
    }
    line.push(`${t.slice(6, 7)}: ${ok}`);
  }
  console.log(src.padEnd(22), line.join(' | '));
}
const pick = (q) => chooseRelays(reports, { n: 2, ...q });
console.log('room-1 signaling JP:', pick({ contextId: 'room-1', use: 'signaling', country: 'JP' }).join(' '));
console.log('room-2 signaling JP:', pick({ contextId: 'room-2', use: 'signaling', country: 'JP' }).join(' '));
console.log('room-1 signaling US:', pick({ contextId: 'room-1', use: 'signaling', country: 'US' }).join(' '), '(r excluded: accept-country JP)');
process.exit(0);
