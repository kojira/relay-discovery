import { finalizeEvent, generateSecretKey } from 'nostr-tools/pure';
import WebSocket from 'ws';
const U = 'ws://127.0.0.1:17820/';
const N = 2000, CONNS = 20;
const evs = Array.from({ length: N }, (_, i) => finalizeEvent({ kind: 1, created_at: Math.floor(Date.now() / 1000), tags: [], content: i % 4 === 0 ? `spam ${i} ai.evmnest.cc` : `normal ${i}` }, generateSecretKey()));
const t0 = Date.now(); let ok = 0, nok = 0;
await Promise.all(Array.from({ length: CONNS }, (_, c) => new Promise((res) => {
  const mine = evs.filter((_, i) => i % CONNS === c); let got = 0;
  const ws = new WebSocket(U);
  ws.on('open', () => { for (const e of mine) ws.send(JSON.stringify(['EVENT', e])); });
  ws.on('message', (m) => { const d = JSON.parse(m); if (d[0] === 'OK') { d[2] ? ok++ : nok++; if (++got === mine.length) { ws.close(); res(); } } });
  ws.on('error', () => res());
})));
const dt = (Date.now() - t0) / 1000;
// count stored
const stored = await new Promise((res) => { const ws = new WebSocket(U); let n = 0; ws.on('open', () => ws.send(JSON.stringify(['COUNT', 'c', { ids: evs.map((e) => e.id) }]))); ws.on('message', (m) => { const d = JSON.parse(m); if (d[0] === 'COUNT') { ws.close(); res(d[2].count); } }); });
console.log(`${N} events in ${dt.toFixed(1)}s (${(N / dt).toFixed(0)}/s), OK true ${ok}, OK false ${nok}, stored ${stored} (expected ${N - N / 4})`);
process.exit(0);
