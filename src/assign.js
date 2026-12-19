// Relay assignment (JP-NIP draft "Relay load and assignment").
//
// A client picks the relays a user should connect to from public records only:
//   - operator reports (kind 30166, signed by the relay's NIP-11 `self` key):
//     load, capacity, uses, accepted countries
//   - uptime histories (kind 30167, signed by the measuring relay's `self` key):
//     5-minute checks with response times and the target's load
// and the user's pubkey, with weighted rendezvous hashing. The same records and
// the same pubkey give the same relays, whoever computes them.
//
// Everything here is pure (no network), so it runs in Node, browsers and tests.
// Weights are integers so that implementations in other languages agree.

import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { normalizeRelayUrl } from './report.js';

export const KIND_TICKET = 30168;
export const KIND_DIGEST = 30169;

/** Provisional values (the spec marks them as such). */
export const DEFAULTS = Object.freeze({
  k: 3, // relays per user
  minUptime: 95, // percent over uptimeWindow, measured by others
  uptimeWindow: 86400,
  minCoverage: 0.5, // share of the window a monitor must have checked
  rttHalf: 500, // ms at which the speed factor is 1/2
  taperStart: 60, // load where new assignments start to taper
  maxLoad: 80, // load at which a relay takes no new users
  holdSeconds: 21600, // a raised step is kept this long
  holdStep: 3600, // the hold looks back at these points
  ticketTtl: 86400,
  heavyFactor: 3, // "heavy": 1-hour median RTT above this many times the 24-hour median
  unstableFails: 2, // "unstable": this many failed checks within one hour
  signalWindow: 3600,
  clearAfter: 86400, // suspicion ends after this long without a signal
  maxReportAge: 2, // reports older than this many times their frequency are stale
  defaultFrequency: 300,
});

// ---------------------------------------------------------------------------
// Measurements from uptime histories

/**
 * Per-monitor numbers over a window ending at `at`.
 * @param {{at:number,state:string,rtt:number|null,load:number|null}[]} slots decoded history
 * @returns {{uptime:number|null, rttMedian:number|null, fails:number, checked:number}}
 */
export function windowStats(slots, at, window, { minCoverage = DEFAULTS.minCoverage, interval = 300 } = {}) {
  let ok = 0, fail = 0;
  const rtts = [];
  for (const s of slots) {
    if (s.at > at || s.at <= at - window) continue;
    if (s.state === 'ok') { ok++; rtts.push(s.rtt); } else if (s.state === 'fail') fail++;
  }
  const checked = ok + fail;
  const expected = Math.max(1, Math.floor(window / interval));
  return {
    checked,
    fails: fail,
    uptime: checked >= expected * minCoverage ? (ok / checked) * 100 : null,
    rttMedian: rtts.length ? upperMedian(rtts) : null,
  };
}

export function lowerMedian(xs) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) / 2)];
}

export function upperMedian(xs) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.ceil((s.length - 1) / 2)];
}

/**
 * Combine monitors at time `at`: uptime is the lower median (a single monitor
 * cannot make a relay look better), RTT the upper median.
 * @param {{monitor:string, slots:object[], interval?:number}[]} histories of one relay, one per monitor
 */
export function measureAt(histories, at, o = {}) {
  const c = { ...DEFAULTS, ...o };
  const ups = [], rtts = [];
  for (const h of histories) {
    const w = windowStats(h.slots, at, c.uptimeWindow, { minCoverage: c.minCoverage, interval: h.interval ?? 300 });
    if (w.uptime !== null) ups.push(w.uptime);
    if (w.rttMedian !== null) rtts.push(w.rttMedian);
  }
  return { monitors: ups.length, uptime: lowerMedian(ups), rtt: upperMedian(rtts) };
}

/** Speed and uptime as one step from 0 to 4 (quarters). */
export function slowStep(uptime, rtt, o = {}) {
  const c = { ...DEFAULTS, ...o };
  if (uptime === null || rtt === null) return 0;
  const up = Math.min(1, Math.max(0, (uptime - c.minUptime) / (100 - c.minUptime)));
  const speed = 1 / (1 + rtt / c.rttHalf);
  return Math.round(up * speed * 4);
}

/**
 * The slow step with hold: the highest step at `now` and at every hour back
 * to `holdSeconds` before. A step that went up stays up for that long, so a
 * relay near a boundary does not flip users back and forth.
 */
export function heldSlowStep(histories, now, o = {}) {
  const c = { ...DEFAULTS, ...o };
  let best = 0;
  for (let t = now; t >= now - c.holdSeconds; t -= c.holdStep) {
    const m = measureAt(histories, t, c);
    best = Math.max(best, slowStep(m.uptime, m.rtt, c));
  }
  return best;
}

/** Taper step from load: 4 below taperStart, 0 at maxLoad, linear between. */
export function taperStep(load, o = {}) {
  const c = { ...DEFAULTS, ...o };
  if (load === null || load === undefined) return 0;
  if (load < c.taperStart) return 4;
  if (load >= c.maxLoad) return 0;
  return Math.round(((c.maxLoad - load) / (c.maxLoad - c.taperStart)) * 4);
}

/**
 * Signs that a relay declared more capacity than it has: it is "heavy" or
 * "unstable" while its load is below taperStart. Judged per monitor at each
 * hour of the last `clearAfter` seconds; an hour counts when more than half
 * of the monitors see it.
 * @returns {{suspect:boolean, since:number|null, signals:string[]}}
 */
export function capacitySuspicion(histories, now, o = {}) {
  const c = { ...DEFAULTS, ...o };
  let last = null;
  const signals = new Set();
  for (let t = now; t > now - c.clearAfter; t -= c.signalWindow) {
    let flagged = 0, judged = 0;
    const seen = new Set();
    for (const h of histories) {
      const day = windowStats(h.slots, t, 86400, { minCoverage: c.minCoverage, interval: h.interval ?? 300 });
      const hour = windowStats(h.slots, t, c.signalWindow, { minCoverage: 0, interval: h.interval ?? 300 });
      if (day.uptime === null) continue;
      judged++;
      const loads = h.slots.filter((s) => s.at <= t && s.at > t - c.signalWindow && s.load !== null).map((s) => s.load);
      const load = loads.length ? Math.max(...loads) : null;
      if (load === null || load >= c.taperStart) continue;
      const heavy = hour.rttMedian !== null && day.rttMedian !== null && day.rttMedian > 0 && hour.rttMedian > c.heavyFactor * day.rttMedian;
      const unstable = hour.fails >= c.unstableFails;
      if (heavy) seen.add('heavy');
      if (unstable) seen.add('unstable');
      if (heavy || unstable) flagged++;
    }
    if (judged > 0 && flagged * 2 > judged) {
      if (last === null) last = t;
      for (const s of seen) signals.add(s);
    }
  }
  return { suspect: last !== null, since: last, signals: [...signals].sort() };
}

// ---------------------------------------------------------------------------
// Candidates and weights

/**
 * Relays that may be assigned, with integer weights.
 * @param {object} q
 * @param {object[]} q.reports verified, parsed operator reports (parseReport + capacity)
 * @param {Map<string, {monitor:string, slots:object[]}[]>} q.histories url -> verified histories by other relays
 * @param {string} q.use e.g. 'social'
 * @param {string} [q.country]
 * @param {string[]} [q.members] restrict to these urls (cluster members)
 * @param {number} q.now
 * @param {Map<string,number>} [q.frequency] report signer -> frequency
 * @param {boolean} [q.forNew] also drop relays under capacity suspicion (default true)
 * @param {boolean} [q.requireMeasured] drop relays without outside measurement (default true)
 * @returns {{url:string, weight:number, capacity:number, slow:number, taper:number, uptime:number|null, rtt:number|null, suspect:boolean}[]}
 */
export function candidates(q, o = {}) {
  const c = { ...DEFAULTS, ...o };
  const forNew = q.forNew ?? true;
  const requireMeasured = q.requireMeasured ?? true;
  const members = q.members ? new Set(q.members.map(normalizeRelayUrl)) : null;
  const latest = new Map();
  for (const r of q.reports) {
    if (!r.url) continue;
    const p = latest.get(r.url);
    if (!p || r.createdAt > p.createdAt) latest.set(r.url, r);
  }
  const out = [];
  for (const r of latest.values()) {
    if (members && !members.has(r.url)) continue;
    const freq = q.frequency?.get(r.pubkey) ?? c.defaultFrequency;
    if (q.now - r.createdAt > c.maxReportAge * freq) continue;
    if (r.load === null || r.load >= c.maxLoad) continue;
    if (r.uses.refuse.includes(q.use) || !r.uses.accept.includes(q.use)) continue;
    if (q.country && r.acceptCountries.length > 0 && !r.acceptCountries.includes(q.country)) continue;
    const hs = (q.histories?.get(r.url) ?? []).filter((h) => h.monitor !== r.pubkey);
    const m = measureAt(hs, q.now, c);
    const measured = m.monitors > 0 && m.uptime >= c.minUptime;
    if (requireMeasured && !measured) continue;
    const sus = capacitySuspicion(hs, q.now, c);
    if (forNew && sus.suspect) continue;
    out.push({
      url: r.url, capacity: r.capacity?.connections ?? null,
      slow: measured ? heldSlowStep(hs, q.now, c) : 2, taper: taperStep(r.load, c),
      uptime: m.uptime, rtt: m.rtt, suspect: sus.suspect, weight: 0,
    });
  }
  // a relay without a capacity tag counts as the median of the others
  const caps = out.map((x) => x.capacity).filter((x) => x > 0);
  const fallback = lowerMedian(caps) ?? 1;
  for (const x of out) {
    if (!(x.capacity > 0)) x.capacity = fallback;
    x.weight = x.capacity * x.slow * x.taper;
  }
  return out.filter((x) => x.weight > 0).sort((a, b) => (a.url < b.url ? -1 : 1));
}

// ---------------------------------------------------------------------------
// Weighted rendezvous hashing

/** u in (0, 1) from sha256("rd-assign\n" + pubkey + "\n" + scope + "\n" + url). */
export function hashUnit(pubkey, scope, url) {
  const h = sha256(utf8ToBytes(`rd-assign\n${pubkey}\n${scope}\n${url}`));
  let x = 0n;
  for (let i = 0; i < 8; i++) x = (x << 8n) | BigInt(h[i]);
  return (Number(x) + 1) / (2 ** 64 + 1);
}

export function hrwScore(pubkey, scope, url, weight) {
  if (!(weight > 0)) return 0;
  return weight / -Math.log(hashUnit(pubkey, scope, url));
}

/** Rank candidates for a user, highest score first. */
export function rank(pubkey, scope, cands) {
  if (!/^[0-9a-f]{64}$/.test(pubkey)) throw new Error('pubkey must be 64 hex chars');
  return cands
    .map((x) => ({ ...x, score: hrwScore(pubkey, scope, x.url, x.weight) }))
    .sort((a, b) => b.score - a.score || (a.url < b.url ? -1 : 1));
}

/** Hash of the candidate list a decision was made from (lines "url weight", sorted by url). */
export function basisHash(cands) {
  const lines = [...cands].sort((a, b) => (a.url < b.url ? -1 : 1)).map((x) => `${x.url} ${x.weight}`).join('\n');
  return bytesToHex(sha256(utf8ToBytes(lines)));
}

/**
 * Decide the relays for a user.
 *  - With a valid ticket whose relays are all still usable, keep it.
 *  - If some ticket relays stopped being usable, replace only those.
 *  - Otherwise assign afresh.
 * Returns null when there are fewer usable relays than k: fall back to NIP-65.
 * @param {object} q as for candidates(), plus pubkey, scope, k, ticket (parseTicket)
 */
export function decide(q, o = {}) {
  const c = { ...DEFAULTS, ...o };
  const k = q.k ?? c.k;
  let fresh = candidates({ ...q, forNew: true }, c);
  let relaxed = false;
  if (fresh.length < k) { fresh = candidates({ ...q, forNew: true, requireMeasured: false }, c); relaxed = true; }
  const ranked = rank(q.pubkey, q.scope, fresh);
  const t = q.ticket;
  if (t && t.scope === q.scope && t.pubkey === q.pubkey && t.expiration > q.now) {
    // relays already in use need only the basic conditions, not the "new users" ones
    const usable = new Set(candidates({ ...q, forNew: false, requireMeasured: false }, c).map((x) => x.url));
    const keep = t.relays.filter((u) => usable.has(u));
    if (keep.length === t.relays.length) return { relays: t.relays, reason: 'ticket', candidates: fresh, relaxed };
    const add = ranked.filter((x) => !keep.includes(x.url)).slice(0, k - keep.length).map((x) => x.url);
    if (keep.length + add.length < k) return null;
    return { relays: [...keep, ...add], reason: 'replaced', candidates: fresh, relaxed };
  }
  if (ranked.length < k) return null;
  return { relays: ranked.slice(0, k).map((x) => x.url), reason: 'new', candidates: fresh, relaxed };
}

// ---------------------------------------------------------------------------
// Tickets (kind 30168) and digests (kind 30169)

/** Unsigned ticket for the user to sign. */
export function buildTicket({ scope, relays, basisAt, cands, now, ttl = DEFAULTS.ticketTtl }) {
  return {
    kind: KIND_TICKET, created_at: now, content: '',
    tags: [
      ['d', scope],
      ...relays.map((u) => ['relay', normalizeRelayUrl(u)]),
      ['basis', String(basisAt), basisHash(cands)],
      ['expiration', String(now + ttl)],
    ],
  };
}

export function parseTicket(ev) {
  if (ev?.kind !== KIND_TICKET) return null;
  const get = (n) => ev.tags.find((t) => t[0] === n);
  const scope = get('d')?.[1];
  const exp = Number(get('expiration')?.[1]);
  const basis = get('basis');
  const relays = [];
  for (const t of ev.tags) {
    if (t[0] !== 'relay') continue;
    try { relays.push(normalizeRelayUrl(t[1])); } catch { /* skip */ }
  }
  if (!scope || !relays.length || !Number.isFinite(exp)) return null;
  return { pubkey: ev.pubkey, scope, relays, expiration: exp, createdAt: ev.created_at, basisAt: Number(basis?.[1]) || null, basisHash: basis?.[2] ?? null };
}

/** Unsigned digest: candidates and weights, for clients that cannot read all records. */
export function buildDigest({ scope, cands, basisAt, now, ttl = 3600 }) {
  return {
    kind: KIND_DIGEST, created_at: now, content: '',
    tags: [
      ['d', scope],
      ['basis', String(basisAt), basisHash(cands)],
      ...[...cands].sort((a, b) => (a.url < b.url ? -1 : 1)).map((x) => ['candidate', x.url, String(x.weight)]),
      ['expiration', String(now + ttl)],
    ],
  };
}

export function parseDigest(ev) {
  if (ev?.kind !== KIND_DIGEST) return null;
  const cands = [];
  for (const t of ev.tags) {
    if (t[0] !== 'candidate') continue;
    const w = Number(t[2]);
    if (!Number.isInteger(w) || w <= 0) continue;
    try { cands.push({ url: normalizeRelayUrl(t[1]), weight: w }); } catch { /* skip */ }
  }
  const basis = ev.tags.find((t) => t[0] === 'basis');
  const scope = ev.tags.find((t) => t[0] === 'd')?.[1];
  const exp = Number(ev.tags.find((t) => t[0] === 'expiration')?.[1]);
  if (!scope) return null;
  return { author: ev.pubkey, scope, cands, basisAt: Number(basis?.[1]) || null, basisHash: basis?.[2] ?? null, expiration: Number.isFinite(exp) ? exp : null };
}

/** Digests are trusted only when at least two authors agree on the same basis hash. */
export function agreedDigest(digests, now) {
  const by = new Map();
  for (const d of digests) {
    if (!d?.basisHash || (d.expiration && d.expiration <= now)) continue;
    if (basisHash(d.cands) !== d.basisHash) continue;
    const s = by.get(d.basisHash) ?? { d, authors: new Set() };
    s.authors.add(d.author);
    by.set(d.basisHash, s);
  }
  const ok = [...by.values()].filter((s) => s.authors.size >= 2).sort((a, b) => b.d.basisAt - a.d.basisAt);
  return ok[0]?.d ?? null;
}

// ---------------------------------------------------------------------------
// Backing off from busy relays

/** Waits after `rate-limited:` / `blocked:`: 60 s, doubling, at most an hour; reset on success. */
export class RelayBackoff {
  constructor({ base = 60, max = 3600 } = {}) { this.base = base; this.max = max; this.state = new Map(); }

  /** Feed the OK/CLOSED message of a relay. */
  note(url, ok, message = '', now = Math.floor(Date.now() / 1000)) {
    if (ok) { this.state.delete(url); return; }
    if (!/^(rate-limited|blocked):/.test(message)) return;
    const prev = this.state.get(url);
    const wait = prev ? Math.min(this.max, prev.wait * 2) : this.base;
    this.state.set(url, { wait, until: now + wait });
  }

  /** True while the client should not send to `url`. */
  waiting(url, now = Math.floor(Date.now() / 1000)) {
    const s = this.state.get(url);
    return !!s && now < s.until;
  }
}
