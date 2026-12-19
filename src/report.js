// NIP-66 operator reports: build, parse and verify kind 30166 events that a
// relay publishes about itself (signed by its NIP-11 `self` key).

import { finalizeEvent, verifyEvent, validateEvent } from 'nostr-tools/pure';

export const KIND_DISCOVERY = 30166;
export const KIND_ANNOUNCE = 10166;
export const USES = ['social', 'dm', 'signaling', 'bulk'];
export const LIMIT_SCOPES = ['pubkey', 'source', 'ephemeral'];
export const MAX_ACCEPTABLE_LOAD = 80;
const CLUSTER_NAME = /^[a-z0-9-]{1,64}$/;

/** Normalize a relay URL (RFC 3986 section 6, as NIP-66 asks for `d`). */
export function normalizeRelayUrl(input) {
  let s = String(input ?? '').trim();
  if (!s) throw new Error('not a relay url: (empty)');
  // a bare host ("m.kojira.io", "host:7777") or a scheme-relative "//host" means wss://
  if (!s.includes('://')) s = `wss://${s.replace(/^\/\//, '')}`;
  const u = new URL(s);
  if (u.protocol !== 'wss:' && u.protocol !== 'ws:') throw new Error(`not a relay url: ${input}`);
  u.hash = '';
  u.search = '';
  if ((u.protocol === 'wss:' && u.port === '443') || (u.protocol === 'ws:' && u.port === '80')) u.port = '';
  if (!u.pathname) u.pathname = '/';
  return u.toString();
}

/** Round to a multiple of `step` (reports SHOULD be rounded). */
export function roundTo(value, step) {
  return Math.round(value / step) * step;
}

/**
 * Build the tags of an operator report.
 * @param {object} r
 * @param {string} r.url relay url
 * @param {number} [r.load] 0-100
 * @param {{scope:string,events:number,seconds:number}[]} [r.limits]
 * @param {{accept?:string[],refuse?:string[]}} [r.uses]
 * @param {string[]} [r.acceptCountries]
 * @param {string} [r.operator] hex pubkey of the operator (NIP-11 `pubkey`), published as `p` so that
 *   clients can find an operator's relays with one `#p` filter
 * @param {string[]} [r.languages] ISO 639-1 codes of the languages the relay serves (NIP-66 `l`)
 * @param {number[]} [r.nips]
 * @param {{name:string,peers:string[]}[]} [r.clusters]
 * @param {number} [r.loadStep] rounding step for load (default 5)
 * @param {{eventsPerSec:number, connections:number}} [r.capacity] what the operator says the relay can take
 *   (load 100 = this much); published as ["capacity", <events/s>, <connections>]
 */
export function buildReportTags(r) {
  const tags = [['d', normalizeRelayUrl(r.url)]];
  if (r.operator) {
    if (!/^[0-9a-f]{64}$/.test(r.operator)) throw new Error(`operator must be a hex pubkey: ${r.operator}`);
    tags.push(['p', r.operator]);
  }
  for (const n of r.nips ?? []) tags.push(['N', String(n)]);
  if (r.load !== undefined && r.load !== null) {
    const load = Math.min(100, Math.max(0, roundTo(r.load, r.loadStep ?? 5)));
    tags.push(['load', String(load)]);
  }
  if (r.capacity) {
    const e = Math.round(r.capacity.eventsPerSec), c = Math.round(r.capacity.connections);
    if (!(e > 0) || !(c > 0)) throw new Error('capacity needs positive eventsPerSec and connections');
    tags.push(['capacity', String(e), String(c)]);
  }
  for (const l of r.limits ?? []) {
    if (!LIMIT_SCOPES.includes(l.scope)) throw new Error(`unknown limit scope: ${l.scope}`);
    tags.push(['limit', l.scope, String(l.events), String(l.seconds)]);
  }
  for (const u of r.uses?.accept ?? []) {
    if (!USES.includes(u)) throw new Error(`unknown use: ${u}`);
    tags.push(['U', u]);
  }
  for (const u of r.uses?.refuse ?? []) {
    if (!USES.includes(u)) throw new Error(`unknown use: ${u}`);
    tags.push(['U', `!${u}`]);
  }
  for (const lang of r.languages ?? []) {
    if (!/^[a-z]{2}$/.test(lang)) throw new Error(`not an ISO 639-1 code: ${lang}`);
    tags.push(['l', lang, 'ISO-639-1']);
  }
  for (const c of r.acceptCountries ?? []) {
    if (!/^[A-Z]{2}$/.test(c)) throw new Error(`not an ISO 3166-1 alpha-2 code: ${c}`);
    tags.push(['accept-country', c]);
  }
  for (const c of r.clusters ?? []) {
    if (!CLUSTER_NAME.test(c.name)) throw new Error(`bad cluster name: ${c.name}`);
    tags.push(['C', c.name]);
    for (const p of c.peers ?? []) tags.push(['peer', c.name, normalizeRelayUrl(p)]);
  }
  return tags;
}

/** Sign an operator report with the relay's `self` secret key. */
export function signReport(report, secretKey, createdAt = Math.floor(Date.now() / 1000)) {
  return finalizeEvent(
    { kind: KIND_DISCOVERY, created_at: createdAt, tags: buildReportTags(report), content: '' },
    secretKey,
  );
}

/** Sign the 10166 announcement that gives the report frequency. */
export function signAnnouncement(frequencySec, secretKey, createdAt = Math.floor(Date.now() / 1000)) {
  return finalizeEvent(
    { kind: KIND_ANNOUNCE, created_at: createdAt, tags: [['frequency', String(frequencySec)]], content: '' },
    secretKey,
  );
}

/** Parse the tags of a 30166 event into a plain object. Unknown tags are ignored. */
export function parseReport(event) {
  const out = {
    url: null, pubkey: event.pubkey, createdAt: event.created_at, load: null, capacity: null, limits: [],
    operator: null, uses: { accept: [], refuse: [] }, acceptCountries: [], nips: [], languages: [], clusters: new Map(),
  };
  for (const t of event.tags) {
    const [name, a, b, c] = t;
    if (name === 'd' && a) {
      try { out.url = normalizeRelayUrl(a); } catch { out.url = null; }
    } else if (name === 'load') {
      const v = Number(a);
      if (Number.isFinite(v) && v >= 0 && v <= 100) out.load = v;
    } else if (name === 'capacity' && !out.capacity) {
      const e = Number(a), c = Number(b);
      if (Number.isInteger(e) && e > 0 && Number.isInteger(c) && c > 0) out.capacity = { eventsPerSec: e, connections: c };
    } else if (name === 'limit' && LIMIT_SCOPES.includes(a)) {
      const events = Number(b), seconds = Number(c);
      if (events > 0 && seconds > 0) out.limits.push({ scope: a, events, seconds });
    } else if (name === 'U' && a) {
      const refuse = a.startsWith('!');
      const u = refuse ? a.slice(1) : a;
      if (USES.includes(u)) (refuse ? out.uses.refuse : out.uses.accept).push(u);
    } else if (name === 'accept-country' && /^[A-Z]{2}$/.test(a ?? '')) {
      out.acceptCountries.push(a);
    } else if (name === 'p' && /^[0-9a-f]{64}$/.test(a ?? '') && !out.operator) {
      out.operator = a; // claimed; check against NIP-11 pubkey before trusting
    } else if (name === 'l' && a && (!b || b === 'ISO-639-1')) {
      out.languages.push(a);
    } else if (name === 'N' && a) {
      const n = Number(a);
      if (Number.isInteger(n)) out.nips.push(n);
    } else if ((name === 'C' || name === 'cluster') && CLUSTER_NAME.test(a ?? '')) { // 'cluster': reports from versions before 2026-12-08
      if (!out.clusters.has(a)) out.clusters.set(a, new Set());
    } else if (name === 'peer' && CLUSTER_NAME.test(a ?? '') && b) {
      try {
        const p = normalizeRelayUrl(b);
        if (!out.clusters.has(a)) out.clusters.set(a, new Set());
        out.clusters.get(a).add(p);
      } catch { /* ignore bad url */ }
    }
  }
  // a peer tag without a matching cluster tag does not count
  for (const [name] of out.clusters) {
    if (!event.tags.some((t) => (t[0] === 'C' || t[0] === 'cluster') && t[1] === name)) out.clusters.delete(name);
  }
  return out;
}

/**
 * Check that a 30166 event is an operator report: valid signature, and
 * signed by the `self` key of the NIP-11 document of the relay in `d`.
 * @param {object} event
 * @param {(url:string)=>Promise<object|null>} fetchNip11
 */
export async function verifyOperatorReport(event, fetchNip11) {
  if (event.kind !== KIND_DISCOVERY) return { ok: false, reason: 'kind' };
  // copy the plain fields: verifyEvent caches its answer on the object it is given
  const plain = {
    id: event.id, pubkey: event.pubkey, created_at: event.created_at, kind: event.kind,
    tags: event.tags, content: event.content, sig: event.sig,
  };
  if (!validateEvent(plain) || !verifyEvent(plain)) return { ok: false, reason: 'signature' };
  const report = parseReport(event);
  if (!report.url) return { ok: false, reason: 'd' };
  let doc;
  try { doc = await fetchNip11(report.url); } catch (e) { return { ok: false, reason: `nip11: ${e.message}` }; }
  const self = typeof doc?.self === 'string' ? doc.self.toLowerCase() : null;
  if (!self || !/^[0-9a-f]{64}$/.test(self)) return { ok: false, reason: 'no self in nip11' };
  if (self !== event.pubkey) return { ok: false, reason: 'pubkey is not nip11 self' };
  return { ok: true, report };
}

/** Fetch a relay's NIP-11 document over HTTP(S). */
export async function fetchNip11(url, { timeoutMs = 5000 } = {}) {
  const http = url.replace(/^ws/, 'http');
  const res = await fetch(http, {
    headers: { Accept: 'application/nostr+json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`http ${res.status}`);
  return res.json();
}
