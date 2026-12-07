// Load estimation from a relay's own numbers.
//
// A sample is a snapshot of counters. Utilization between two samples is the
// highest of: connections / max, accepted events per second / max, and the
// share of time the writer was busy.
//
// "Accepted" means events that got past the write policy (strfry: written +
// duplicates; nostrfy: accepted). Events that the policy drops (for example
// ephemeral floods from a blocked source) cost little and are not counted, so
// that the operator's own ceiling (e.g. strfry-ratelimit total_rate_per_sec)
// can be used as maxEventsPerSec. `load` is the 90th percentile of the
// utilizations inside the window, so that one spike does not move it.

/** Parse Prometheus text format into Map<"name{labels}", number>. */
export function parsePrometheus(text) {
  const out = new Map();
  for (const line of text.split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^([a-zA-Z_:][a-zA-Z0-9_:]*(?:\{[^}]*\})?)\s+(-?[0-9.eE+-]+|NaN)/);
    if (m) out.set(m[1], Number(m[2]));
  }
  return out;
}

/** Turn strfry /metrics text into a sample. */
export function strfrySample(text, at = Date.now()) {
  const m = parsePrometheus(text);
  const get = (k) => m.get(k) ?? 0;
  return {
    at,
    connections: get('strfry_connections_current'),
    eventsIn: get('nostr_client_messages_total{verb="EVENT"}'),
    accepted: get('strfry_write_events_total') + get('strfry_write_dups_total'),
    writeBusyUs: get('strfry_write_time_microseconds_total'),
    rejected: get('strfry_write_rejected_total'),
  };
}

/** Turn a nostrfy stats object (NIP-11 `stats`, or stats.json) into a sample. */
export function nostrfySample(stats, at = Date.now()) {
  return {
    at,
    connections: stats?.connections?.active ?? 0,
    eventsIn: stats?.events?.received ?? 0,
    accepted: (stats?.events?.accepted ?? 0) + (stats?.events?.duplicate ?? 0),
    rejected: stats?.events?.rejected ?? 0,
    queue: stats?.db_queue?.pending_msgs ?? 0,
    overloaded: stats?.db_overloaded ?? 0,
  };
}

/**
 * Utilization (0..1) between two samples.
 * @param {object} prev
 * @param {object} cur
 * @param {object} caps operator limits
 * @param {number} [caps.maxConnections]
 * @param {number} [caps.maxEventsPerSec]
 * @param {number} [caps.maxQueue] queue length that counts as full (nostrfy)
 */
export function utilization(prev, cur, caps) {
  const dt = (cur.at - prev.at) / 1000;
  if (!(dt > 0)) return null;
  const parts = [];
  if (caps.maxConnections) parts.push(cur.connections / caps.maxConnections);
  if (caps.maxEventsPerSec) {
    const counter = cur.accepted !== undefined && prev.accepted !== undefined ? 'accepted' : 'eventsIn';
    const d = cur[counter] - prev[counter];
    if (d >= 0) parts.push(d / dt / caps.maxEventsPerSec);
  }
  if (cur.writeBusyUs !== undefined && prev.writeBusyUs !== undefined) {
    const d = cur.writeBusyUs - prev.writeBusyUs;
    if (d >= 0) parts.push(d / (dt * 1e6));
  }
  if (caps.maxQueue && cur.queue !== undefined) parts.push(cur.queue / caps.maxQueue);
  if (cur.overloaded) parts.push(1);
  if (parts.length === 0) return null;
  return Math.min(1, Math.max(0, ...parts));
}

/** Share of writes rejected between two samples (0..1), or null. */
export function rejectRatio(prev, cur) {
  const ev = cur.eventsIn - prev.eventsIn;
  const rej = cur.rejected - prev.rejected;
  if (!(ev > 0) || rej < 0) return null;
  return Math.min(1, rej / ev);
}

export function percentile(values, p) {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const i = Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1);
  return s[Math.max(0, i)];
}

/** Keeps samples for a window and gives the load (0..100). */
export class LoadWindow {
  constructor(caps, { windowMs = 5 * 60_000, pct = 90 } = {}) {
    this.caps = caps;
    this.windowMs = windowMs;
    this.pct = pct;
    this.samples = [];
    this.utils = [];
  }

  add(sample) {
    const prev = this.samples.at(-1);
    if (prev && sample.at > prev.at) {
      const u = utilization(prev, sample, this.caps);
      // a counter that went down means the relay restarted: skip that interval
      if (u !== null && sample.eventsIn >= prev.eventsIn) this.utils.push({ at: sample.at, u });
    }
    this.samples.push(sample);
    const cutoff = sample.at - this.windowMs;
    this.samples = this.samples.filter((s) => s.at >= cutoff).slice(-1000);
    this.utils = this.utils.filter((x) => x.at >= cutoff);
  }

  /** Load in percent, or null until two samples are in. */
  load() {
    const p = percentile(this.utils.map((x) => x.u), this.pct);
    return p === null ? null : Math.round(p * 100);
  }
}
