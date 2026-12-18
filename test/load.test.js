import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  parsePrometheus, strfrySample, nostrfySample, utilization, LoadWindow, percentile, rejectRatio,
} from '../src/load.js';

const metrics = readFileSync(new URL('./fixtures/strfry-metrics-x.txt', import.meta.url), 'utf8');
const nip11 = JSON.parse(readFileSync(new URL('./fixtures/nostrfy-nip11-n.json', import.meta.url), 'utf8'));

test('parse real strfry metrics', () => {
  const m = parsePrometheus(metrics);
  assert.ok(m.get('strfry_connections_current') > 0);
  const s = strfrySample(metrics, 0);
  assert.ok(s.eventsIn > 0 && s.writeBusyUs > 0);
});

test('parse real nostrfy stats', () => {
  const s = nostrfySample(nip11.stats, 0);
  assert.ok(s.connections >= 0 && s.eventsIn > 0);
});

test('utilization counts accepted events, not everything received', () => {
  // 100 EVENT messages/s arrive, the write policy drops all but 1/s
  const a = { at: 0, connections: 0, eventsIn: 0, accepted: 0, writeBusyUs: 0 };
  const b = { at: 10_000, connections: 0, eventsIn: 1000, accepted: 10, writeBusyUs: 0 };
  assert.equal(utilization(a, b, { maxEventsPerSec: 50 }), 0.02);
});

test('strfry sample reads accepted = written + dups', () => {
  const s = strfrySample('strfry_write_events_total 7\nstrfry_write_dups_total 3\nnostr_client_messages_total{verb="EVENT"} 99\n', 0);
  assert.equal(s.accepted, 10);
  assert.equal(s.eventsIn, 99);
});

test('utilization takes the highest part', () => {
  const a = { at: 0, connections: 100, eventsIn: 0, writeBusyUs: 0 };
  const b = { at: 10_000, connections: 100, eventsIn: 500, writeBusyUs: 2_000_000 };
  // conn 100/1000=0.1, rate 50/s / 100 = 0.5, writer 2s/10s = 0.2
  assert.equal(utilization(a, b, { maxConnections: 1000, maxEventsPerSec: 100 }), 0.5);
  assert.equal(utilization(a, { ...b, at: 0 }, {}), null);
});

test('LoadWindow uses the 90th percentile and ignores restarts', () => {
  const w = new LoadWindow({ maxEventsPerSec: 100 }, { windowMs: 1e9 });
  let ev = 0;
  w.add({ at: 0, connections: 0, eventsIn: 0 });
  for (let i = 1; i <= 20; i++) {
    ev += i === 20 ? 10_000 : 10; // 10/s = 10%, one spike at the end
    w.add({ at: i * 1000, connections: 0, eventsIn: ev });
  }
  assert.equal(w.load(), 10, 'one spike in 20 intervals does not move p90');
  // relay restart: counter goes back to a small number; that interval is skipped
  w.add({ at: 21_000, connections: 0, eventsIn: 5 });
  assert.equal(w.load(), 10);
  assert.equal(new LoadWindow({}).load(), null);
});

test('percentile', () => {
  assert.equal(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 90), 9);
  assert.equal(percentile([], 90), null);
});

test('rejectRatio', () => {
  assert.equal(rejectRatio({ eventsIn: 0, rejected: 0 }, { eventsIn: 100, rejected: 5 }), 0.05);
  assert.equal(rejectRatio({ eventsIn: 0, rejected: 0 }, { eventsIn: 0, rejected: 0 }), null);
});

test('LoadWindow uses new caps for later samples', () => {
  const w = new LoadWindow({ maxEventsPerSec: 100 }, { windowMs: 60_000 });
  w.add({ at: 0, connections: 0, eventsIn: 0, accepted: 0, writeBusyUs: 0 });
  w.add({ at: 10_000, connections: 0, eventsIn: 50, accepted: 50, writeBusyUs: 0 });
  assert.equal(w.load(), 5);
  w.caps = { maxEventsPerSec: 10 };
  w.add({ at: 20_000, connections: 0, eventsIn: 100, accepted: 100, writeBusyUs: 0 });
  assert.equal(w.load(), 50);
});
