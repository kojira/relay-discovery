import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAuditTags, parseAudit, aggregateAudits, AUDIT_WINDOWS } from '../src/audit.js';
import { AuditStore } from '../src/audit-node.js';

const U = 'wss://e.example/';
function storeWith(pattern, start, step = 300) {
  const s = new AuditStore(null);
  pattern.forEach((ok, i) => s.add({ url: U, at: start + i * step, ok, rttOpen: 50, rttRead: 20 }));
  return s;
}

test('uptime over a window and how much of it was covered', () => {
  // 12 checks over one hour, 3 failed
  const s = storeWith([1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1].map(Boolean), 1000);
  const u = s.uptime(U, 3600, 1000 + 11 * 300);
  assert.equal(u.checks, 12);
  assert.equal(u.pct, 75);
  assert.equal(u.covered, 3300);
});

test('audit tags round-trip', () => {
  const s = storeWith(Array(300).fill(true), 0);
  s.sawReport(U, 5);
  const now = 299 * 300;
  const tags = buildAuditTags(U, s, now);
  const a = parseAudit({ kind: 30166, pubkey: 'm', created_at: now, tags });
  assert.equal(a.target, U);
  assert.equal(a.seenSince, 5);
  assert.equal(a.uptime.get(86400).pct, 100);
  assert.ok(AUDIT_WINDOWS.every((w) => w > now || a.uptime.has(w)));
});

const audit = (monitor, at, pct, window, covered, seen) => ({ target: U, monitor, at, uptime: new Map([[window, { pct, covered }]]), seenSince: seen, rttOpen: 1 });

test('aggregate uses the lower median, so one monitor cannot lift a relay', () => {
  const now = 10_000;
  const r = aggregateAudits([
    audit('a', now, 99, 3600, 3600, 100),
    audit('b', now, 80, 3600, 3600, 200),
    audit('c', now, 100, 3600, 3600, 300), // a friendly monitor
  ], { window: 3600, now });
  assert.equal(r.monitors, 3);
  assert.equal(r.uptime, 99);
  assert.equal(r.firstSeen, 200);
  const two = aggregateAudits([audit('a', now, 99, 3600, 3600, 100), audit('c', now, 100, 3600, 3600, 50)], { window: 3600, now });
  assert.equal(two.uptime, 99, 'with two monitors, the lower one counts');
  assert.equal(two.firstSeen, 100, 'and the later first sighting');
});

test('aggregate ignores stale audits and windows not yet covered', () => {
  const now = 10_000;
  const r = aggregateAudits([
    audit('a', now - 5000, 100, 3600, 3600, 1), // stale
    audit('b', now, 100, 3600, 1200, 1), // only 20 minutes of checks
  ], { window: 3600, now });
  assert.equal(r.monitors, 1);
  assert.equal(r.measured, 0);
  assert.equal(r.uptime, null);
});

test('latest audit per monitor wins', () => {
  const now = 10_000;
  const r = aggregateAudits([audit('a', now - 600, 50, 3600, 3600, 1), audit('a', now, 90, 3600, 3600, 1)], { window: 3600, now });
  assert.equal(r.uptime, 90);
});

import { encodeHistory, decodeHistory } from '../src/audit.js';
test('uptime history round-trips: ok with rtt, fail, not checked, load', () => {
  const now = 1_000_000_200;
  const probes = [[now - 600, 1, 45, 10, 5], [now - 300, 0, -1, -1, -1], [now, 1, 70000, 1, 100]];
  const h = encodeHistory(probes, { now, days: 1, interval: 300 });
  const d = decodeHistory(JSON.stringify(h));
  assert.equal(d.length, 288);
  const last3 = d.slice(-3);
  assert.deepEqual(last3.map((x) => x.state), ['ok', 'fail', 'ok']);
  assert.equal(last3[0].rtt, 45);
  assert.equal(last3[0].load, 5);
  assert.equal(last3[1].load, null);
  assert.equal(last3[2].rtt, 65533, 'rtt is capped');
  assert.equal(d[0].state, 'none');
  assert.ok(JSON.stringify(h).length < 2000);
  // a week at 5-minute slots stays small
  assert.ok(JSON.stringify(encodeHistory(probes, { now })).length < 12000);
});
