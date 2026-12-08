import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseRelays, eligible, rendezvousScore } from '../src/select.js';
import { mutualPeers, clusterMembers, eventClusters, tagForCluster } from '../src/cluster.js';

const now = 1_000_000;
const rep = (url, o = {}) => ({
  url, pubkey: `pk-${url}`, createdAt: now - 10, load: 20, limits: [],
  uses: { accept: ['social', 'signaling'], refuse: [] }, acceptCountries: [], nips: [],
  clusters: new Map(), ...o,
});

test('eligible filters by use, load, age and country', () => {
  const rs = [
    rep('wss://ok/'),
    rep('wss://busy/', { load: 80 }),
    rep('wss://old/', { createdAt: now - 601 }),
    rep('wss://refuse/', { uses: { accept: ['social'], refuse: ['signaling'] } }),
    rep('wss://jp/', { acceptCountries: ['JP'] }),
    rep('wss://noload/', { load: null }),
  ];
  const urls = (q) => eligible(rs, { use: 'signaling', now, ...q }).map((r) => r.url).sort();
  assert.deepEqual(urls({ country: 'US' }), ['wss://ok/']);
  assert.deepEqual(urls({ country: 'JP' }), ['wss://jp/', 'wss://ok/']);
});

test('eligible keeps only the newest report per relay', () => {
  const rs = [rep('wss://a/', { load: 90, createdAt: now - 5 }), rep('wss://a/', { load: 10, createdAt: now - 50 })];
  assert.equal(eligible(rs, { use: 'social', now }).length, 0);
});

test('chooseRelays: same context, same relays; contexts spread; one relay leaving moves little', () => {
  const urls = Array.from({ length: 12 }, (_, i) => `wss://r${i}.example/`);
  const rs = urls.map((u) => rep(u));
  const pick = (ctx, list = rs) => chooseRelays(list, { contextId: ctx, use: 'signaling', now, n: 3 });
  assert.deepEqual(pick('room-1'), pick('room-1'));
  const used = new Set();
  for (let i = 0; i < 50; i++) for (const u of pick(`room-${i}`)) used.add(u);
  assert.ok(used.size >= 10, `50 rooms should use most relays, used ${used.size}`);
  // remove one relay: rooms that did not use it keep their set; others change by one
  const gone = urls[3];
  const rest = rs.filter((r) => r.url !== gone);
  for (let i = 0; i < 50; i++) {
    const before = pick(`room-${i}`), after = pick(`room-${i}`, rest);
    const kept = before.filter((u) => after.includes(u)).length;
    assert.equal(kept, before.includes(gone) ? 2 : 3);
  }
  assert.throws(() => chooseRelays(rs, { use: 'social' }));
  assert.match(rendezvousScore('a', 'wss://b/'), /^[0-9a-f]{64}$/);
});

const withPeers = (url, peers, name = 'jp') => rep(url, { clusters: new Map([[name, new Set(peers)]]) });

test('mutualPeers needs both sides', () => {
  const m = new Map([
    ['wss://a/', withPeers('wss://a/', ['wss://b/', 'wss://c/', 'wss://f/'])],
    ['wss://b/', withPeers('wss://b/', ['wss://a/'])],
    ['wss://c/', withPeers('wss://c/', ['wss://a/'])],
    ['wss://f/', withPeers('wss://f/', [])],
  ]);
  assert.deepEqual(mutualPeers('wss://a/', 'jp', m), ['wss://b/', 'wss://c/']);
  assert.deepEqual(mutualPeers('wss://f/', 'jp', m), []);
  assert.deepEqual(mutualPeers('wss://a/', 'other', m), []);
});

test('clusterMembers: mutual links from via, one-sided ignored, separate same-name groups', () => {
  const m = new Map([
    // triangle a-b-c, plus e peering with b and c, plus d naming a (a does not name d)
    ['wss://a/', withPeers('wss://a/', ['wss://b/', 'wss://c/'])],
    ['wss://b/', withPeers('wss://b/', ['wss://a/', 'wss://c/', 'wss://e/'])],
    ['wss://c/', withPeers('wss://c/', ['wss://a/', 'wss://b/', 'wss://e/'])],
    ['wss://d/', withPeers('wss://d/', ['wss://a/'])],
    ['wss://e/', withPeers('wss://e/', ['wss://b/', 'wss://c/'])],
    // another triangle with the same name, not connected
    ['wss://x/', withPeers('wss://x/', ['wss://y/', 'wss://z/'])],
    ['wss://y/', withPeers('wss://y/', ['wss://x/', 'wss://z/'])],
    ['wss://z/', withPeers('wss://z/', ['wss://x/', 'wss://y/'])],
  ]);
  assert.deepEqual(clusterMembers('jp', m, 'wss://a/'), ['wss://a/', 'wss://b/', 'wss://c/', 'wss://e/']);
  assert.deepEqual(clusterMembers('jp', m, 'wss://x/'), ['wss://x/', 'wss://y/', 'wss://z/']);
  assert.deepEqual(clusterMembers('jp', m, 'wss://d/'), [], 'nobody names d back');
});

test('clusterMembers: two relays that name each other are a cluster', () => {
  const m = new Map([
    ['wss://r/', withPeers('wss://r/', ['wss://x/'])],
    ['wss://x/', withPeers('wss://x/', ['wss://r/'])],
  ]);
  assert.deepEqual(clusterMembers('jp', m, 'wss://r/'), ['wss://r/', 'wss://x/']);
});

test('cluster tag helpers', () => {
  const t = tagForCluster({ kind: 1, tags: [['p', 'x']], content: '' }, 'jp');
  assert.deepEqual(eventClusters(t), ['jp']);
  assert.equal(tagForCluster(t, 'jp'), t);
});
