// Delete the events listed in a JSONL backup via NIP-86 removeevents (500 per call: 1000 ids exceed rpc.max_admin_body_bytes 65536).
//   NF_TOKEN=... node nf-purge.mjs <events.jsonl> [rpc url]
import { readFileSync } from 'node:fs';
const [file, url = 'http://127.0.0.1:8090/'] = process.argv.slice(2);
const ids = readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l).id);
let removed = 0, skipped = 0, notFound = 0;
for (let i = 0; i < ids.length; i += 500) {
  const chunk = ids.slice(i, i + 500);
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/nostr+json+rpc', Authorization: `Bearer ${process.env.NF_TOKEN}` }, body: JSON.stringify({ method: 'removeevents', params: [chunk] }) });
  const text = await r.text(); let j; try { j = JSON.parse(text); } catch { console.log('bad response', r.status, text.slice(0, 200)); process.exit(1); }
  if (!r.ok || j.error) { console.log('error at', i, j.error); process.exit(1); }
  removed += j.result.removed; skipped += j.result.skipped; notFound += j.result.not_found;
  if ((i / 500) % 20 === 0) console.log(`${i + chunk.length}/${ids.length}: removed ${removed}, skipped ${skipped}, not found ${notFound}`);
}
console.log(`done: ${ids.length} ids, removed ${removed}, skipped ${skipped}, not found ${notFound}`);
