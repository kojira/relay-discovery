import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePolicy, latestPolicy, checkRequirements, replayMembership, KIND_POLICY, KIND_POLL, KIND_POLL_RESPONSE } from '../src/governance.js';
import { parseReport, buildReportTags } from '../src/report.js';

const F = 'f'.repeat(64);
const policyEv = (version = 1, extra = []) => ({
  kind: KIND_POLICY, pubkey: F, created_at: 1000 + version, content: 'test',
  tags: [['d', 'jp-cluster'], ['version', String(version)], ['max-relays', '5'], ['min-age', '604800'],
    ['min-uptime', '95', '259200'], ['accept-country', 'JP'], ['l', 'ja', 'ISO-639-1'],
    ['require-use', 'social'], ['require-nip', '77'], ['min-pubkey-limit', '30', '60'], ['max-load', '80'],
    ['vote-period', '100'], ['quorum', 'majority'],
    ['member', 'wss://r/'], ['member', 'wss://x/'], ['member', 'wss://m/'], ...extra],
});
// operators: r and x run by A, m by B, new relays by C/D
const ops = { 'wss://r/': 'A', 'wss://x/': 'A', 'wss://m/': 'B', 'wss://e/': 'C', 'wss://g/': 'D' };
const opOf = (u) => ops[u] ?? null;
let n = 0;
const poll = (author, action, relay, at, period = 100) => ({ kind: KIND_POLL, id: `p${++n}`, pubkey: author, created_at: at,
  tags: [['a', `${KIND_POLICY}:${F}:jp-cluster`], ['action', action, relay], ['option', 'yes', 'Yes'], ['option', 'no', 'No'], ['endsAt', String(at + period)]] });
const vote = (p, who, opt, at) => ({ kind: KIND_POLL_RESPONSE, pubkey: who, created_at: at, tags: [['e', p.id], ['response', opt]] });

test('parsePolicy and latestPolicy', () => {
  const p = parsePolicy(policyEv());
  assert.equal(p.address, `31166:${F}:jp-cluster`);
  assert.equal(p.maxRelays, 5);
  assert.deepEqual(p.minUptime, { value: 95, window: 259200 });
  assert.deepEqual(p.founding, ['wss://r/', 'wss://x/', 'wss://m/']);
  assert.equal(latestPolicy([policyEv(1), policyEv(3), policyEv(2)]).version, 3);
});

test('one vote per operator, majority of operators passes', () => {
  const pol = parsePolicy(policyEv());
  const p = poll('B', 'admit', 'wss://e/', 2000);
  // voters are A and B (2 operators). B yes only: 1 of 2 is not more than half
  let r = replayMembership(pol, [p], [vote(p, 'B', 'yes', 2010)], opOf, { now: 3000 });
  assert.deepEqual(r.members, ['wss://m/', 'wss://r/', 'wss://x/']);
  assert.equal(r.decisions[0].result, 'rejected');
  // A also yes: 2 of 2
  r = replayMembership(pol, [p], [vote(p, 'B', 'yes', 2010), vote(p, 'A', 'yes', 2020)], opOf, { now: 3000 });
  assert.deepEqual(r.members, ['wss://e/', 'wss://m/', 'wss://r/', 'wss://x/']);
});

test('votes from non-voters and after endsAt do not count; latest answer wins', () => {
  const pol = parsePolicy(policyEv());
  const p = poll('A', 'admit', 'wss://e/', 2000);
  const r = replayMembership(pol, [p], [
    vote(p, 'A', 'yes', 2010), vote(p, 'B', 'yes', 2020), vote(p, 'B', 'no', 2030), // B changed to no
    vote(p, 'C', 'yes', 2040), // C is not a voter
    vote(p, 'B', 'yes', 2200), // after endsAt
  ], opOf, { now: 3000 });
  assert.equal(r.decisions[0].yes, 1);
  assert.equal(r.decisions[0].result, 'rejected');
});

test('only operators of members can propose; open proposals do not apply yet', () => {
  const pol = parsePolicy(policyEv());
  const bad = poll('C', 'admit', 'wss://g/', 2000);
  const open = poll('A', 'admit', 'wss://e/', 2900);
  const r = replayMembership(pol, [bad, open], [vote(open, 'A', 'yes', 2910), vote(open, 'B', 'yes', 2920)], opOf, { now: 2950 });
  assert.equal(r.decisions[0].result, 'invalid');
  assert.equal(r.open[0].result, 'passing');
  assert.equal(r.members.includes('wss://e/'), false);
});

test('a new member votes on later proposals; removal and cooldown', () => {
  const pol = parsePolicy(policyEv());
  const p1 = poll('A', 'admit', 'wss://e/', 2000);
  const p2 = poll('A', 'admit', 'wss://g/', 2200); // voters now A, B, C
  const p3 = poll('B', 'remove', 'wss://e/', 2400);
  const p4 = poll('A', 'admit', 'wss://e/', 2550); // within cooldown after removal at 2500
  const r = replayMembership(pol, [p1, p2, p3, p4], [
    vote(p1, 'A', 'yes', 2001), vote(p1, 'B', 'yes', 2002),
    vote(p2, 'A', 'yes', 2201), vote(p2, 'C', 'yes', 2202), // 2 of 3 operators
    vote(p3, 'B', 'yes', 2402), vote(p3, 'D', 'yes', 2403), // only B of A,B,C,D (D is not a voter): rejected
    vote(p4, 'A', 'yes', 2551), vote(p4, 'B', 'yes', 2552),
  ], opOf, { now: 5000 });
  assert.deepEqual(r.decisions.map((d) => d.result), ['passed', 'passed', 'rejected', 'invalid']);
  assert.deepEqual(r.members, ['wss://e/', 'wss://g/', 'wss://m/', 'wss://r/', 'wss://x/']);
});

test('max-relays and requirements', () => {
  const pol = { ...parsePolicy(policyEv()), maxRelays: 3 };
  const p = poll('A', 'admit', 'wss://e/', 2000);
  const r = replayMembership(pol, [p], [vote(p, 'A', 'yes', 2001), vote(p, 'B', 'yes', 2002)], opOf, { now: 3000 });
  assert.equal(r.decisions[0].reason, 'cluster is full');
  const pol2 = parsePolicy(policyEv());
  const r2 = replayMembership(pol2, [p], [vote(p, 'A', 'yes', 2001), vote(p, 'B', 'yes', 2002)], opOf, { now: 3000, eligible: () => false });
  assert.equal(r2.decisions[0].reason, 'does not meet the requirements');
});

test('checkRequirements lists each condition', () => {
  const pol = parsePolicy(policyEv());
  const report = parseReport({ kind: 30166, pubkey: 'p', created_at: 1, content: '', tags: buildReportTags({
    url: 'wss://e/', load: 10, limits: [{ scope: 'pubkey', events: 300, seconds: 180 }],
    uses: { accept: ['social', 'dm'] }, acceptCountries: ['JP'], languages: ['ja'], nips: [1, 77] }) });
  const nip11 = { pubkey: 'a'.repeat(64), supported_nips: [1, 77] };
  const ok = checkRequirements(pol, { report, nip11, firstSeen: 0, uptime: 99, now: 700000 });
  assert.equal(ok.ok, true, JSON.stringify(ok.checks.filter((c) => c.ok !== true)));
  const young = checkRequirements(pol, { report, nip11, firstSeen: 690000, uptime: 99, now: 700000 });
  assert.equal(young.ok, false);
  assert.equal(young.checks.find((c) => c.name === 'min-age').ok, false);
  const unmeasured = checkRequirements(pol, { report, nip11, firstSeen: 0, uptime: null, now: 700000 });
  assert.equal(unmeasured.checks.find((c) => c.name === 'min-uptime').ok, null);
  assert.equal(unmeasured.ok, false);
});

test('removal passes with a majority and blocks re-admission for vote-period', () => {
  const pol = parsePolicy(policyEv());
  const p1 = poll('A', 'admit', 'wss://e/', 2000);
  const p2 = poll('A', 'remove', 'wss://e/', 2200); // voters A, B, C
  const p3 = poll('A', 'admit', 'wss://e/', 2350); // removed at 2300, cooldown until 2400
  const p4 = poll('A', 'admit', 'wss://e/', 2500);
  const r = replayMembership(pol, [p1, p2, p3, p4], [
    vote(p1, 'A', 'yes', 2001), vote(p1, 'B', 'yes', 2002),
    vote(p2, 'A', 'yes', 2201), vote(p2, 'B', 'yes', 2202),
    vote(p3, 'A', 'yes', 2351), vote(p3, 'B', 'yes', 2352),
    vote(p4, 'A', 'yes', 2501), vote(p4, 'B', 'yes', 2502),
  ], opOf, { now: 5000 });
  assert.deepEqual(r.decisions.map((d) => d.result), ['passed', 'passed', 'invalid', 'passed']);
  assert.equal(r.decisions[2].reason, 'removed recently');
  assert.ok(r.members.includes('wss://e/'));
});
