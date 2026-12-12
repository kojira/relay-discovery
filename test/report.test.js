import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSecretKey, getPublicKey, finalizeEvent } from 'nostr-tools/pure';
import {
  buildReportTags, signReport, parseReport, verifyOperatorReport, normalizeRelayUrl,
} from '../src/report.js';

const sk = generateSecretKey();
const pk = getPublicKey(sk);
const base = {
  url: 'wss://Relay.Example.com:443',
  load: 23,
  limits: [{ scope: 'pubkey', events: 300, seconds: 180 }],
  uses: { accept: ['social', 'signaling'], refuse: ['bulk'] },
  acceptCountries: ['JP'],
  nips: [1, 11],
  clusters: [{ name: 'jp-social', peers: ['wss://b.example', 'wss://c.example/'] }],
};

test('normalizeRelayUrl', () => {
  assert.equal(normalizeRelayUrl('wss://Relay.Example.com:443'), 'wss://relay.example.com/');
  assert.equal(normalizeRelayUrl('ws://a.b:80/x?y#z'), 'ws://a.b/x');
  assert.throws(() => normalizeRelayUrl('https://a.b'));
});

test('buildReportTags rounds load and writes all tags', () => {
  const tags = buildReportTags(base);
  assert.deepEqual(tags[0], ['d', 'wss://relay.example.com/']);
  assert.deepEqual(tags.find((t) => t[0] === 'load'), ['load', '25']);
  assert.deepEqual(tags.find((t) => t[0] === 'limit'), ['limit', 'pubkey', '300', '180']);
  assert.deepEqual(tags.filter((t) => t[0] === 'U').map((t) => t[1]), ['social', 'signaling', '!bulk']);
  assert.deepEqual(tags.find((t) => t[0] === 'accept-country'), ['accept-country', 'JP']);
  assert.deepEqual(tags.filter((t) => t[0] === 'peer'), [
    ['peer', 'jp-social', 'wss://b.example/'], ['peer', 'jp-social', 'wss://c.example/'],
  ]);
});

test('buildReportTags rejects unknown values', () => {
  assert.throws(() => buildReportTags({ url: 'wss://a', uses: { accept: ['video'] } }));
  assert.throws(() => buildReportTags({ url: 'wss://a', acceptCountries: ['jp'] }));
  assert.throws(() => buildReportTags({ url: 'wss://a', clusters: [{ name: 'JP Social', peers: [] }] }));
  assert.throws(() => buildReportTags({ url: 'wss://a', limits: [{ scope: 'ip', events: 1, seconds: 1 }] }));
});

test('parseReport round trip', () => {
  const ev = signReport(base, sk, 1000);
  const r = parseReport(ev);
  assert.equal(r.url, 'wss://relay.example.com/');
  assert.equal(r.load, 25);
  assert.deepEqual(r.uses, { accept: ['social', 'signaling'], refuse: ['bulk'] });
  assert.deepEqual([...r.clusters.get('jp-social')], ['wss://b.example/', 'wss://c.example/']);
  assert.equal(r.createdAt, 1000);
});

test('parseReport ignores peer tags without a cluster tag, and junk', () => {
  const ev = finalizeEvent({
    kind: 30166, created_at: 1, content: '',
    tags: [['d', 'wss://a.example'], ['peer', 'x', 'wss://b.example'], ['load', '250'], ['U', 'video'], ['limit', 'pubkey', '-1', '10']],
  }, sk);
  const r = parseReport(ev);
  assert.equal(r.clusters.size, 0);
  assert.equal(r.load, null);
  assert.deepEqual(r.uses.accept, []);
  assert.deepEqual(r.limits, []);
});

test('verifyOperatorReport checks NIP-11 self', async () => {
  const ev = signReport(base, sk);
  const ok = await verifyOperatorReport(ev, async () => ({ self: pk }));
  assert.equal(ok.ok, true);
  const other = await verifyOperatorReport(ev, async () => ({ self: getPublicKey(generateSecretKey()) }));
  assert.equal(other.ok, false);
  const noSelf = await verifyOperatorReport(ev, async () => ({ pubkey: pk }));
  assert.equal(noSelf.ok, false, 'pubkey (admin contact) must not be accepted in place of self');
  const tampered = { ...ev, tags: ev.tags.map((t) => (t[0] === 'load' ? ['load', '0'] : t)) };
  assert.equal((await verifyOperatorReport(tampered, async () => ({ self: pk }))).reason, 'signature');
});

test('parseReport still reads the old cluster tag', () => {
  const r = parseReport({ kind: 30166, pubkey: 'p', created_at: 1, content: '', tags: [['d', 'wss://a/'], ['cluster', 'jp'], ['peer', 'jp', 'wss://b/']] });
  assert.deepEqual([...r.clusters.get('jp')], ['wss://b/']);
});

test('operator p tag round-trips and is validated', () => {
  const op = 'b'.repeat(64);
  const tags = buildReportTags({ url: 'wss://a/', operator: op });
  assert.deepEqual(tags.find((t) => t[0] === 'p'), ['p', op]);
  assert.equal(parseReport({ kind: 30166, pubkey: 'x', created_at: 1, content: '', tags }).operator, op);
  assert.throws(() => buildReportTags({ url: 'wss://a/', operator: 'npub1xyz' }));
});

test('normalizeRelayUrl accepts hosts without a scheme', () => {
  assert.equal(normalizeRelayUrl('m.kojira.io'), 'wss://m.kojira.io/');
  assert.equal(normalizeRelayUrl('  relay.example.com:7777 '), 'wss://relay.example.com:7777/');
  assert.equal(normalizeRelayUrl('//relay.example.com/path'), 'wss://relay.example.com/path');
  assert.equal(normalizeRelayUrl('ws://127.0.0.1:7777'), 'ws://127.0.0.1:7777/');
  assert.throws(() => normalizeRelayUrl('https://relay.example.com'));
  assert.throws(() => normalizeRelayUrl(''));
});
