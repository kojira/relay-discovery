import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULTS, windowStats, measureAt, slowStep, heldSlowStep, taperStep, capacitySuspicion,
  candidates, hashUnit, rank, decide, buildTicket, parseTicket, buildDigest, parseDigest,
  agreedDigest, basisHash, RelayBackoff, lowerMedian, upperMedian,
} from '../src/assign.js';
import { buildReportTags, parseReport } from '../src/report.js';

const now = 1_800_000_000;
const pk = (i) => i.toString(16).padStart(64, '0');

/** A history of `n` five-minute slots ending at `end`. */
function hist(monitor, { end = now, days = 2, rtt = 100, load = 30, fail = () => false, rttAt, loadAt } = {}) {
  const slots = [];
  const start = Math.floor(end / 300) * 300 - (days * 288 - 1) * 300;
  for (let at = start; at <= end; at += 300) {
    const f = fail(at);
    slots.push({ at, state: f ? 'fail' : 'ok', rtt: f ? null : (rttAt ? rttAt(at) : rtt), load: loadAt ? loadAt(at) : load });
  }
  return { monitor, slots, interval: 300 };
}

function report(url, o = {}) {
  const tags = buildReportTags({
    url, load: o.load ?? 30, uses: { accept: ['social'] },
    capacity: o.capacity === null ? undefined : (o.capacity ?? { eventsPerSec: 10, connections: 1000 }),
    acceptCountries: o.countries,
  });
  return parseReport({ pubkey: o.pubkey ?? `self-${url}`, created_at: o.createdAt ?? now - 60, tags });
}

test('capacity tag round-trips and bad values are ignored', () => {
  const r = report('wss://a.example/', { capacity: { eventsPerSec: 40, connections: 2000 } });
  assert.deepEqual(r.capacity, { eventsPerSec: 40, connections: 2000 });
  const bad = parseReport({ pubkey: 'x', created_at: 1, tags: [['d', 'wss://a/'], ['capacity', '-1', 'x']] });
  assert.equal(bad.capacity, null);
  assert.throws(() => buildReportTags({ url: 'wss://a/', capacity: { eventsPerSec: 0, connections: 1 } }));
});

test('medians', () => {
  assert.equal(lowerMedian([3, 1, 2, 4]), 2);
  assert.equal(upperMedian([3, 1, 2, 4]), 3);
  assert.equal(lowerMedian([]), null);
});

test('windowStats needs coverage for uptime', () => {
  const h = hist('m', { fail: (at) => at % 3000 === 0 });
  const w = windowStats(h.slots, now, 86400);
  assert.ok(w.uptime > 89 && w.uptime < 91, String(w.uptime));
  const sparse = { slots: h.slots.filter((_, i) => i % 4 === 0) };
  assert.equal(windowStats(sparse.slots, now, 86400).uptime, null);
});

test('measureAt uses the lower median of uptime over monitors', () => {
  const good = hist('m1'), bad = hist('m2', { fail: (at) => at % 1200 === 0 }), ok = hist('m3');
  const m = measureAt([good, bad, ok], now);
  assert.equal(m.monitors, 3);
  assert.equal(m.uptime, 100);
  const m2 = measureAt([good, bad], now);
  assert.ok(m2.uptime < 80, 'with two monitors the lower one counts');
});

test('slowStep and taperStep', () => {
  assert.equal(slowStep(100, 0), 4);
  assert.equal(slowStep(100, 500), 2);
  assert.equal(slowStep(97.5, 0), 2);
  assert.equal(slowStep(94, 0), 0);
  assert.equal(taperStep(59), 4);
  assert.equal(taperStep(60), 4);
  assert.equal(taperStep(70), 2);
  assert.equal(taperStep(75), 1);
  assert.equal(taperStep(80), 0);
  assert.equal(taperStep(null), 0);
});

test('heldSlowStep keeps a raised step for the hold time', () => {
  // fast until 2 hours ago, slow since
  const h = hist('m', { rttAt: (at) => (at > now - 7200 ? 1500 : 50) });
  assert.equal(slowStep(measureAt([h], now).uptime, measureAt([h], now).rtt), 4, 'the 24h median still fast');
  const slowAll = hist('m', { rtt: 1500 });
  assert.equal(heldSlowStep([slowAll], now), 1);
  // recovered one hour ago after a slow day: the step stays at the higher value seen
  const rec = hist('m', { rttAt: (at) => (at > now - 3600 ? 50 : 1500) });
  assert.equal(heldSlowStep([rec], now), slowStep(100, measureAt([rec], now).rtt));
});

test('capacitySuspicion: heavy or unstable while load is low', () => {
  const calm = hist('m', { rtt: 100, load: 30 });
  assert.equal(capacitySuspicion([calm], now).suspect, false);
  const heavy = hist('m', { rttAt: (at) => (at > now - 3600 ? 900 : 100), load: 30 });
  const s = capacitySuspicion([heavy], now);
  assert.equal(s.suspect, true);
  assert.deepEqual(s.signals, ['heavy']);
  // the same slowness with high load is not suspicious: the relay says it is busy
  const busy = hist('m', { rttAt: (at) => (at > now - 3600 ? 900 : 100), load: 70 });
  assert.equal(capacitySuspicion([busy], now).suspect, false);
  const unstable = hist('m', { fail: (at) => at > now - 3600 && at % 900 === 0 });
  assert.deepEqual(capacitySuspicion([unstable], now).signals, ['unstable']);
  // signals older than clearAfter are forgotten
  const old = hist('m', { days: 3, rttAt: (at) => (at > now - 30 * 3600 && at < now - 29 * 3600 ? 900 : 100) });
  assert.equal(capacitySuspicion([old], now).suspect, false);
  // one monitor of three seeing it is not enough
  assert.equal(capacitySuspicion([heavy, calm, calm], now).suspect, false);
});

function world(specs) {
  const reports = [], histories = new Map();
  for (const s of specs) {
    reports.push(report(s.url, s));
    histories.set(reports.at(-1).url, (s.hist ?? [hist('wss://other1/'), hist('wss://other2/')]));
  }
  return { reports, histories };
}

test('candidates: filters and integer weights', () => {
  const w = world([
    { url: 'wss://big.example/', capacity: { eventsPerSec: 40, connections: 2000 } },
    { url: 'wss://small.example/', capacity: { eventsPerSec: 10, connections: 1000 } },
    { url: 'wss://busy.example/', load: 85 },
    { url: 'wss://tapering.example/', load: 70 },
    { url: 'wss://nocap.example/', capacity: null },
    { url: 'wss://stale.example/', createdAt: now - 700 },
    { url: 'wss://unmeasured.example/', hist: [] },
    { url: 'wss://us.example/', countries: ['US'] },
  ]);
  const c = candidates({ ...w, use: 'social', country: 'JP', now });
  const by = Object.fromEntries(c.map((x) => [new URL(x.url).host, x]));
  assert.deepEqual(Object.keys(by).sort(), ['big.example', 'nocap.example', 'small.example', 'tapering.example']);
  assert.equal(by['big.example'].weight, 2000 * by['big.example'].slow * 4);
  assert.equal(by['tapering.example'].taper, 2);
  assert.equal(by['nocap.example'].capacity, 1000, 'median of the others');
  for (const x of c) assert.ok(Number.isInteger(x.weight));
  // self-measurement does not count
  const self = world([{ url: 'wss://a.example/', pubkey: 'S', hist: [hist('S')] }]);
  assert.equal(candidates({ ...self, use: 'social', now }).length, 0);
});

test('hashUnit is in (0,1) and stable', () => {
  const u = hashUnit(pk(1), 'jp-cluster', 'wss://a/');
  assert.ok(u > 0 && u < 1);
  assert.equal(u, hashUnit(pk(1), 'jp-cluster', 'wss://a/'));
  assert.notEqual(u, hashUnit(pk(1), 'social', 'wss://a/'));
});

test('weighted HRW spreads users by weight; removing a relay moves only its users', () => {
  const cands = [
    { url: 'wss://a/', weight: 4 }, { url: 'wss://b/', weight: 2 }, { url: 'wss://c/', weight: 1 }, { url: 'wss://d/', weight: 1 },
  ];
  const first = new Map();
  const N = 20000;
  for (let i = 0; i < N; i++) {
    const top = rank(pk(i), 's', cands)[0].url;
    first.set(top, (first.get(top) ?? 0) + 1);
  }
  const share = (u) => first.get(u) / N;
  assert.ok(Math.abs(share('wss://a/') - 0.5) < 0.02, String(share('wss://a/')));
  assert.ok(Math.abs(share('wss://b/') - 0.25) < 0.02);
  let moved = 0;
  for (let i = 0; i < 2000; i++) {
    const before = rank(pk(i), 's', cands)[0].url;
    const after = rank(pk(i), 's', cands.filter((x) => x.url !== 'wss://c/'))[0].url;
    if (before !== after) { moved++; assert.equal(before, 'wss://c/'); }
  }
  assert.ok(moved > 0);
  assert.throws(() => rank('npub1xyz', 's', cands));
});

test('decide: new, keep ticket, replace only the failed relay, fall back', () => {
  const specs = ['a', 'b', 'c', 'd', 'e'].map((n) => ({ url: `wss://${n}.example/` }));
  const w = world(specs);
  const q = { ...w, use: 'social', now, pubkey: pk(7), scope: 'jp-cluster' };
  const d1 = decide(q);
  assert.equal(d1.reason, 'new');
  assert.equal(d1.relays.length, 3);
  assert.deepEqual(decide(q).relays, d1.relays, 'deterministic');
  const ticket = parseTicket({ pubkey: pk(7), ...buildTicket({ scope: 'jp-cluster', relays: d1.relays, basisAt: now, cands: d1.candidates, now }) });
  // a relay's load goes to 70: it tapers for new users, but ticket holders stay
  const w2 = world(specs.map((s) => (s.url === d1.relays[0] ? { ...s, load: 70 } : s)));
  assert.equal(decide({ ...q, ...w2, ticket }).reason, 'ticket');
  // a relay goes to 85: only it is replaced
  const gone = d1.relays[1];
  const w3 = world(specs.map((s) => (s.url === gone ? { ...s, load: 85 } : s)));
  const d3 = decide({ ...q, ...w3, ticket });
  assert.equal(d3.reason, 'replaced');
  assert.deepEqual(d3.relays.filter((u) => u !== d3.relays[2]), d1.relays.filter((u) => u !== gone));
  assert.ok(!d3.relays.includes(gone));
  // expired ticket: fresh decision
  assert.equal(decide({ ...q, ticket: { ...ticket, expiration: now - 1 } }).reason, 'new');
  // too few relays: null (use NIP-65)
  assert.equal(decide({ ...q, ...world(specs.slice(0, 2)) }), null);
});

test('decide relaxes the measurement rule when there are too few measured relays', () => {
  const w = world([
    { url: 'wss://a.example/' }, { url: 'wss://b.example/', hist: [] }, { url: 'wss://c.example/', hist: [] },
  ]);
  const d = decide({ ...w, use: 'social', now, pubkey: pk(1), scope: 's' });
  assert.equal(d.relaxed, true);
  assert.equal(d.relays.length, 3);
});

test('tickets and digests', () => {
  const cands = [{ url: 'wss://b/', weight: 8 }, { url: 'wss://a/', weight: 4 }];
  const t = buildTicket({ scope: 'jp-cluster', relays: ['wss://a'], basisAt: now - 10, cands, now });
  assert.equal(t.kind, 30168);
  const pt = parseTicket({ pubkey: pk(1), ...t });
  assert.deepEqual(pt.relays, ['wss://a/']);
  assert.equal(pt.expiration, now + DEFAULTS.ticketTtl);
  assert.equal(pt.basisHash, basisHash(cands));
  assert.equal(basisHash(cands), basisHash([...cands].reverse()), 'order does not matter');
  const dg = buildDigest({ scope: 'jp-cluster', cands, basisAt: now - 10, now });
  const p1 = parseDigest({ pubkey: 'A', ...dg }), p2 = parseDigest({ pubkey: 'B', ...dg });
  assert.equal(agreedDigest([p1], now), null, 'one author is not enough');
  assert.equal(agreedDigest([p1, p2], now).basisHash, basisHash(cands));
  const forged = { ...p2, cands: [{ url: 'wss://b/', weight: 800 }] };
  assert.equal(agreedDigest([p1, forged], now), null, 'a digest whose list does not match its hash is ignored');
});

test('RelayBackoff', () => {
  const b = new RelayBackoff();
  b.note('wss://a/', false, 'rate-limited: slow down', now);
  assert.equal(b.waiting('wss://a/', now + 30), true);
  assert.equal(b.waiting('wss://a/', now + 61), false);
  b.note('wss://a/', false, 'rate-limited: again', now + 61);
  assert.equal(b.waiting('wss://a/', now + 61 + 100), true);
  b.note('wss://a/', false, 'invalid: bad sig', now);
  b.note('wss://a/', true, '', now + 300);
  assert.equal(b.waiting('wss://a/', now + 301), false);
});

// The simulation of the spec, §13: seven relays with different limits, users
// arriving 100 per report. Each relay's load is its users / its real limit × 80.
function simulate({ declared, real, rtt, perStep = 100, total = 9000, suspicion = true }) {
  const urls = Object.keys(real);
  const users = new Map(urls.map((u) => [u, 0]));
  const tickets = [];
  let flagged = new Set();
  let id = 0;
  while (id < total) {
    const cands = [];
    for (const u of urls) {
      // the relay measures its load against the capacity its operator set
      const reported = Math.min(100, Math.round((users.get(u) / declared[u]) * 80));
      if (reported >= 80) continue;
      // outside, it looks "heavy" once it is past its real limit while reporting low load
      if (suspicion && reported < 60 && users.get(u) > real[u]) flagged.add(u);
      if (flagged.has(u)) continue;
      const slow = slowStep(100, rtt[u] ?? 100);
      cands.push({ url: u, weight: (declared[u] / 10) * slow * taperStep(reported) });
    }
    const live = cands.filter((x) => x.weight > 0);
    if (live.length < 1) break;
    for (let i = 0; i < perStep && id < total; i++, id++) {
      const top = rank(pk(id + 1), 'jp-cluster', live)[0].url;
      users.set(top, users.get(top) + 1);
      tickets.push(top);
    }
  }
  return Object.fromEntries(urls.map((u) => [u, Math.round((users.get(u) / real[u]) * 100)]));
}

test('simulation: relays fill to about 80% of their limit; overstated capacity is caught', () => {
  const real = { big1: 4000, big2: 4000, mid1: 1500, mid2: 1500, small1: 400, small2: 400, slow: 2000 };
  const rtt = { slow: 600 };
  const r = simulate({ declared: real, real, rtt, total: 9000 });
  for (const u of ['big1', 'big2', 'mid1', 'mid2']) assert.ok(r[u] >= 60 && r[u] <= 100, `${u} ${r[u]}`);
  for (const u of Object.keys(real)) assert.ok(r[u] <= 105, `${u} over its limit: ${r[u]}`);
  // small1 declares 10x its capacity
  const lie = simulate({ declared: { ...real, small1: 4000 }, real, rtt, total: 9000 });
  assert.ok(lie.small1 <= 110, `caught near its limit: ${lie.small1}`);
  const noCheck = simulate({ declared: { ...real, small1: 4000 }, real, rtt, total: 9000, suspicion: false });
  assert.ok(noCheck.small1 > 300, `without the check it overflows: ${noCheck.small1}`);
});
