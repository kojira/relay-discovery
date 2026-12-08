// Append each relay's latest verified operator report (url, created_at, load) to a JSONL file,
// once per run. Kind 30166 is replaceable, so relays keep only the newest; this keeps history.
//   node tools/record-loads.mjs <out.jsonl> [relay ...]
import { appendFileSync, readFileSync, existsSync } from 'node:fs';
import { query } from '../src/net.js';
import { KIND_DISCOVERY, verifyOperatorReport, fetchNip11 } from '../src/report.js';
const [out, ...rel] = process.argv.slice(2);
const relays = rel.length ? rel : ['wss://r.kojira.io/', 'wss://x.kojira.io/', 'wss://n.kojira.io/', 'wss://yabu.me/'];
const seen = new Set(existsSync(out) ? readFileSync(out, 'utf8').trim().split('\n').filter(Boolean).slice(-2000).map((l) => { const j = JSON.parse(l); return `${j.url} ${j.created_at}`; }) : []);
const evs = await query(relays, { kinds: [KIND_DISCOVERY], since: Math.floor(Date.now() / 1000) - 3600 });
const nip = new Map(); const n11 = (u) => { if (!nip.has(u)) nip.set(u, fetchNip11(u).catch(() => null)); return nip.get(u); };
let added = 0;
for (const e of evs) {
  const v = await verifyOperatorReport(e, n11);
  if (!v.ok) continue;
  const k = `${v.report.url} ${e.created_at}`;
  if (seen.has(k)) continue; seen.add(k);
  appendFileSync(out, JSON.stringify({ url: v.report.url, created_at: e.created_at, load: v.report.load }) + '\n');
  added++;
}
console.log(new Date().toISOString(), `recorded ${added}`);
process.exit(0);
