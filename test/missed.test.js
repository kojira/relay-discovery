import test from 'node:test'; import assert from 'node:assert/strict';
import { WebSocketServer, WebSocket } from 'ws';
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { matchFilters } from 'nostr-tools';
import { measure, relayUrl, relayList, deletedIds, missing, profile, SEARCH_RELAYS, PROFILE_RELAYS } from '../src/missed.js';

test('only public wss relays are used', () => {
  assert.equal(relayUrl('WSS://Yabu.me/'), 'wss://yabu.me');
  for (const u of ['ws://yabu.me', 'wss://127.0.0.1', 'wss://192.168.3.3:7777', 'wss://localhost', 'wss://[::1]', 'nope']) assert.equal(relayUrl(u), null, u);
  assert.deepEqual(relayList({ tags: [['r', 'wss://a.example'], ['r', 'wss://b.example', 'read'], ['r', 'wss://c.example', 'write']] }), { read: ['wss://a.example', 'wss://b.example'], write: ['wss://a.example', 'wss://c.example'] });
});
test('profiles never yield unsafe picture addresses', () => {
  assert.equal(profile({ content: '{"picture":"javascript:alert(1)"}' }).picture, null);
  assert.equal(profile({ content: '{"picture":"http://a.example/x.png"}' }).picture, null);
  assert.equal(profile({ content: 'broken' }).name, ''); assert.equal(profile({ content: 'null' }).name, '');
});
test('only the author can delete a post', () => {
  const posts = [{ id: '1', pubkey: 'a', created_at: 5 }, { id: '2', pubkey: 'b', created_at: 5 }];
  assert.deepEqual([...deletedIds(posts, [{ kind: 5, pubkey: 'a', tags: [['e', '1'], ['e', '2']] }])], ['1']);
  assert.deepEqual(missing(posts, ['r'], new Map([['1', new Set(['r'])]])).map((p) => p.id), ['2']);
});
test('measures both directions against real sockets', async () => {
  const wss = new WebSocketServer({ port: 0 }), stores = new Map(), down = new Set(); await new Promise((r) => wss.on('listening', r));
  wss.on('connection', (ws, req) => { const u = decodeURIComponent(req.url.slice(1)); if (down.has(u)) return ws.close(); ws.on('message', (d) => { const [t, id, ...f] = JSON.parse(d); if (t !== 'REQ') return; for (const x of f) for (const e of (stores.get(u) ?? []).filter((e) => matchFilters([x], e)).slice(0, x.limit ?? 1e9)) ws.send(JSON.stringify(['EVENT', id, e])); ws.send(JSON.stringify(['EOSE', id])); }); });
  class Fake extends WebSocket { constructor(u) { super(`ws://127.0.0.1:${wss.address().port}/${encodeURIComponent(u)}`); } }
  const now = Math.floor(Date.now() / 1000), put = (u, ...e) => stores.set(u, [...(stores.get(u) ?? []), ...e]), who = () => { const sk = generateSecretKey(); return { pk: getPublicKey(sk), ev: (kind, tags, content = '', ago = 3600) => finalizeEvent({ kind, tags, content, created_at: now - ago }, sk) }; };
  const [me, a, b] = [who(), who(), who()], mine = 'wss://mine.example', other = 'wss://other.example';
  put(PROFILE_RELAYS[0], me.ev(3, [['p', a.pk], ['p', b.pk]]), me.ev(10002, [['r', mine]]), a.ev(0, [], '{"display_name":"A","picture":"https://a.example/i.png"}'), a.ev(3, [['p', me.pk]]), a.ev(10002, [['r', other]]), b.ev(10002, [['r', mine]]));
  const a1 = a.ev(1, [], 'one'), a2 = a.ev(1, [], 'two', 4000), a3 = a.ev(1, [], 'deleted', 5000), b1 = b.ev(1, [], 'b'), m1 = me.ev(1, [], 'mine');
  put(SEARCH_RELAYS[0], a1, a2, a3, b1, m1, a.ev(5, [['e', a3.id]])); put(mine, a2, b1, m1); put(other, a1);
  const r = await measure({ me: me.pk, WebSocketImpl: Fake });
  const x = r.unseen.find((p) => p.pubkey === a.pk);
  assert.deepEqual([x.missing, x.total, x.mutual, x.display, x.picture], [1, 2, true, 'A', 'https://a.example/i.png']); assert.equal(r.unseen.find((p) => p.pubkey === b.pk).missing, 0);
  assert.deepEqual(r.unseenBy.map((p) => [p.pubkey, p.missing, p.total]), [[a.pk, 1, 1]]);
  down.add(other); assert.deepEqual((await measure({ me: me.pk, WebSocketImpl: Fake })).unknown, 1, 'a relay that does not answer is not counted as missing');
  down.add(mine); await assert.rejects(measure({ me: me.pk, WebSocketImpl: Fake }), /read-failed/);
  for (const c of wss.clients) c.terminate(); wss.close();
});
