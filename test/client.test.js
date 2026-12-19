import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSecretKey, getPublicKey, finalizeEvent } from 'nostr-tools/pure';
import { findRelays } from '../src/client.js';
import { signReport } from '../src/report.js';
import { encodeHistory, KIND_UPTIME_HISTORY } from '../src/audit.js';
import { buildTicket } from '../src/assign.js';
import { matchFilter } from 'nostr-tools/filter';

const now = 1_800_000_000;
const relays = ['a', 'b', 'c', 'd'].map((n) => ({ url: `wss://${n}.example/`, sk: generateSecretKey() }));
for (const r of relays) r.pk = getPublicKey(r.sk);
const user = generateSecretKey();
const userPk = getPublicKey(user);

function events({ fakeSelf = false, ticket } = {}) {
  const evs = [];
  for (const r of relays) {
    evs.push(signReport({ url: r.url, load: 20, uses: { accept: ['social'] }, capacity: { eventsPerSec: 10, connections: 1000 } }, r.sk, now - 60));
    // each other relay measures r
    for (const m of relays) {
      if (m === r) continue;
      const probes = [];
      for (let at = now - 86400 + 300; at <= now; at += 300) probes.push([at, 1, 80, 90, 20]);
      evs.push(finalizeEvent({ kind: KIND_UPTIME_HISTORY, created_at: now - 30, content: JSON.stringify(encodeHistory(probes, { now, days: 2 })), tags: [['d', r.url], ['monitor', m.url]] }, m.sk));
    }
  }
  if (fakeSelf) evs.push(signReport({ url: 'wss://evil.example/', load: 0, uses: { accept: ['social'] } }, generateSecretKey(), now - 10));
  if (ticket) evs.push(finalizeEvent(ticket, user));
  return evs;
}

const nip11 = async (url) => {
  const r = relays.find((x) => x.url === url);
  if (!r) return { self: '00'.repeat(32) };
  return { self: r.pk };
};

test('findRelays reads, verifies and assigns; a forged report is ignored; the ticket is kept', async () => {
  const evs = events({ fakeSelf: true });
  const query = async (_urls, filter) => evs.filter((e) => matchFilter(filter, e));
  const r = await findRelays({ pubkey: userPk, readFrom: ['wss://read/'], query, fetchNip11: nip11, now });
  assert.equal(r.reason, 'new');
  assert.equal(r.relays.length, 3);
  assert.equal(r.candidates.length, 4);
  assert.ok(!r.relays.includes('wss://evil.example/'));
  const t = buildTicket({ scope: 'social', relays: r.relays, basisAt: now, cands: r.candidates, now: now - 100 });
  const evs2 = events({ ticket: t });
  const r2 = await findRelays({ pubkey: userPk, readFrom: ['wss://read/'], query: async (_u, f) => evs2.filter((e) => matchFilter(f, e)), fetchNip11: nip11, now });
  assert.equal(r2.reason, 'ticket');
  assert.deepEqual(r2.relays, r.relays);
});

test('findRelays returns null without reports', async () => {
  assert.equal(await findRelays({ pubkey: userPk, readFrom: [], query: async () => [], fetchNip11: nip11, now }), null);
});
