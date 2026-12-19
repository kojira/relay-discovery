import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderRouterConfig, decide, AuthorLimiter, TotalLimiter } from '../src/strfry.js';

test('renderRouterConfig writes one down stream per cluster with peers', () => {
  const cfg = renderRouterConfig({
    clusters: [{ name: 'jp-social', peers: ['wss://b.example/', 'wss://c.example/'] }, { name: 'empty', peers: [] }],
    pluginCmd: '/opt/rd/bin/cluster-filter.js',
    extraStreams: '    pull_in {\n        dir = "down"\n        urls = [ "wss://w.example" ]\n    }\n',
  });
  assert.match(cfg, /cluster_jp_social \{/);
  assert.match(cfg, /dir = "down"/);
  assert.match(cfg, /filter = \{\}/);
  assert.match(cfg, /pluginDown = "\/opt\/rd\/bin\/cluster-filter.js --cluster jp-social"/);
  assert.match(cfg, /"wss:\/\/c.example\/"/);
  assert.doesNotMatch(cfg, /cluster_empty/);
  assert.match(cfg, /pull_in \{/);
});

const ctx = (o = {}) => ({
  cluster: 'jp', peers: new Set(['wss://b.example/']), isBanned: () => false, overLimit: () => false, now: 1000, ...o,
});
const req = (tags, o = {}) => ({
  type: 'new', sourceType: 'Stream', sourceInfo: 'wss://b.example', event: { id: 'x', pubkey: 'p', kind: 1, tags }, ...o,
});

test('decide accepts events from peers, tagged or not, ephemeral included', () => {
  assert.equal(decide(req([['C', 'jp']]), ctx()).action, 'accept');
  assert.equal(decide(req([]), ctx()).action, 'accept');
  assert.equal(decide(req([['C', 'other']]), ctx()).action, 'accept', 'the C tag does not decide copying');
  const eph = req([]); eph.event.kind = 20001;
  assert.equal(decide(eph, ctx()).action, 'accept');
  assert.match(decide(eph, ctx({ overEphemeral: () => true })).msg, /ephemeral total/);
  assert.equal(decide(req([]), ctx({ overEphemeral: () => true })).action, 'accept', 'the ephemeral limit is for ephemeral kinds only');
  const auth = req([]); auth.event.kind = 22242;
  assert.match(decide(auth, ctx()).msg, /relay-local/);
});

test('decide rejects what the NIP says to reject', () => {
  const cases = [
    [req([['C', 'jp'], ['-']]), 'protected'],
    [req([['C', 'jp'], ['expiration', '999']]), 'expired'],
    [req([['C', 'jp']], { sourceInfo: 'wss://evil.example' }), 'not a peer'],
    [req([['C', 'jp']], { sourceType: 'IP4' }), 'not a cluster stream'],
    [req([['C', 'jp'], ['-']], { sourceType: 'Sync' }), 'protected'],
  ];
  for (const [r, why] of cases) {
    const d = decide(r, ctx());
    assert.notEqual(d.action, 'accept', why);
    assert.match(d.msg, new RegExp(why));
  }
  assert.match(decide(req([['C', 'jp']]), ctx({ isBanned: () => true })).msg, /banned/);
  assert.match(decide(req([['C', 'jp']]), ctx({ overLimit: () => true })).msg, /rate-limited/);
  assert.equal(decide(req([['C', 'jp'], ['expiration', '2000']]), ctx()).action, 'accept');
  assert.equal(decide(req([['C', 'jp']], { sourceType: 'Sync' }), ctx()).action, 'accept');
  const big = req([['C', 'jp']]); big.event.content = 'x'.repeat(2000);
  assert.match(decide(big, ctx({ maxEventBytes: 1000 })).msg, /too large/);
  assert.match(decide(req([['C', 'jp'], ['t', '1'], ['t', '2']]), ctx({ maxTags: 2 })).msg, /too many tags/);
});

test('AuthorLimiter counts by author in a sliding window', () => {
  const l = new AuthorLimiter(2, 10);
  assert.equal(l.hit('a', 0), false);
  assert.equal(l.hit('a', 1), false);
  assert.equal(l.hit('a', 2), true);
  assert.equal(l.hit('b', 2), false);
  assert.equal(l.hit('a', 20), false, 'old hits expire');
});

test('total limit bounds events across many authors', () => {
  const t = new TotalLimiter(1, 5);
  let passed = 0;
  for (let i = 0; i < 20; i++) if (!t.hit(1000)) passed++;
  assert.equal(passed, 5);
  assert.equal(t.hit(1002), false); // refilled 2
  assert.equal(t.hit(1002), false);
  assert.equal(t.hit(1002), true);
});

test('decide rejects when the cluster total is exceeded', () => {
  const req = { type: 'new', sourceType: 'Stream', event: { id: 'x', pubkey: 'p', kind: 1, tags: [['C', 'k']], content: '' } };
  const ctx = { cluster: 'k', peers: null, isBanned: () => false, overLimit: () => false, overTotal: () => true };
  assert.equal(decide(req, ctx).msg, 'rate-limited: cluster total');
});
