// Audits: members measure each other from outside and publish the results as
// NIP-66 monitor events (kind 30166 about another relay, signed by the
// measuring relay's NIP-11 `self` key). Uptime and "seen since" come from
// these measurements, not from the relay's own claims.
// Pure functions (also bundled for the browser); probing lives in audit-node.js.

import { KIND_DISCOVERY, normalizeRelayUrl } from './report.js';

/** Uptime windows every auditor publishes; policies pick one of them. */
export const AUDIT_WINDOWS = [3600, 21600, 86400, 259200, 604800];

/** Tags of a monitor event about `url`. */
export function buildAuditTags(url, store, now) {
  const tags = [['d', normalizeRelayUrl(url)]];
  const last = store.last(url);
  if (last && last[1]) {
    if (last[2] >= 0) tags.push(['rtt-open', String(last[2])]);
    if (last[3] >= 0) tags.push(['rtt-read', String(last[3])]);
  }
  for (const w of AUDIT_WINDOWS) {
    const u = store.uptime(url, w, now);
    // ["uptime", <percent>, <window seconds>, <seconds actually covered by checks>]
    if (u) tags.push(['uptime', u.pct.toFixed(1), String(w), String(u.covered)]);
  }
  const seen = store.state.firstSeen[url];
  if (seen) tags.push(['seen-since', String(seen)]);
  return tags;
}

/** Parse a monitor event made by an auditor. */
export function parseAudit(ev) {
  if (ev?.kind !== KIND_DISCOVERY) return null;
  let target; try { target = normalizeRelayUrl(ev.tags.find((t) => t[0] === 'd')?.[1]); } catch { return null; }
  const uptime = new Map();
  for (const t of ev.tags) {
    if (t[0] !== 'uptime') continue;
    const pct = Number(t[1]), w = Number(t[2]), covered = Number(t[3]);
    if (Number.isFinite(pct) && w > 0 && covered >= 0) uptime.set(w, { pct, covered });
  }
  const seen = Number(ev.tags.find((t) => t[0] === 'seen-since')?.[1]);
  const rtt = Number(ev.tags.find((t) => t[0] === 'rtt-open')?.[1]);
  return { target, monitor: ev.pubkey, at: ev.created_at, uptime, seenSince: Number.isFinite(seen) && seen > 0 ? seen : null, rttOpen: Number.isFinite(rtt) ? rtt : null };
}

/**
 * Combine the audits of one relay from several monitors (members).
 * Uses the lower median for uptime and the later median for "seen since", so
 * a single monitor cannot make a relay look better than most monitors see it.
 * @param {object[]} audits parsed audits of one target (parseAudit)
 * @param {object} o
 * @param {number} o.window uptime window (one of AUDIT_WINDOWS)
 * @param {number} [o.now]
 * @param {number} [o.maxAge] ignore audits older than this (seconds, default 1800)
 * @returns {{monitors:number, uptime:number|null, measured:number, firstSeen:number|null}}
 */
export function aggregateAudits(audits, { window, now = Math.floor(Date.now() / 1000), maxAge = 1800 }) {
  const latest = new Map();
  for (const a of audits) {
    if (now - a.at > maxAge) continue;
    const p = latest.get(a.monitor);
    if (!p || a.at > p.at) latest.set(a.monitor, a);
  }
  const fresh = [...latest.values()];
  // a window counts only when the monitor has been checking for (almost) all of it
  const pcts = fresh.map((a) => a.uptime.get(window)).filter((u) => u && u.covered >= window * 0.9).map((u) => u.pct).sort((x, y) => x - y);
  const seen = fresh.map((a) => a.seenSince).filter(Boolean).sort((x, y) => x - y);
  return {
    monitors: fresh.length,
    measured: pcts.length,
    uptime: pcts.length ? pcts[Math.floor((pcts.length - 1) / 2)] : null,
    firstSeen: seen.length ? seen[Math.ceil((seen.length - 1) / 2)] : null,
  };
}

// ---------------------------------------------------------------------------
// Uptime history (provisional kind 30167): one addressable event per measured
// relay and monitor, d = relay url, holding the last days of checks.
// content: {"v":1,"start":<unix>,"interval":<s>,"rtt":"<base64 u16 LE>","load":"<base64 u8>"}
//   rtt slot: 0 = not checked, 1 = check failed, n >= 2 = ok, open RTT n-2 ms
//   load slot: 255 = unknown, else the target's own verified operator-report load
// Tags: ["d", url], ["monitor", <monitor relay url>] (its NIP-11 self signs the event)
export const KIND_UPTIME_HISTORY = 30167;

const b64 = (bytes) => (typeof Buffer !== 'undefined' ? Buffer.from(bytes).toString('base64') : btoa(String.fromCharCode(...bytes)));
const unb64 = (s) => (typeof Buffer !== 'undefined' ? new Uint8Array(Buffer.from(s, 'base64')) : Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));

/**
 * @param {[number, number, number, number, number?][]} probes [at, ok, rttOpen, rttRead, load]
 */
export function encodeHistory(probes, { now, days = 7, interval = 300 }) {
  const slots = Math.ceil((days * 86400) / interval);
  const start = Math.floor(now / interval) * interval - (slots - 1) * interval;
  const rtt = new Uint16Array(slots);
  const load = new Uint8Array(slots).fill(255);
  for (const [at, ok, rttOpen, , ld] of probes) {
    const i = Math.floor((at - start) / interval);
    if (i < 0 || i >= slots) continue;
    rtt[i] = ok ? Math.min(65535, Math.max(0, rttOpen) + 2) : 1;
    if (Number.isFinite(ld) && ld >= 0 && ld <= 100) load[i] = ld;
  }
  const le = new Uint8Array(slots * 2);
  for (let i = 0; i < slots; i++) { le[2 * i] = rtt[i] & 255; le[2 * i + 1] = rtt[i] >> 8; }
  return { v: 1, start, interval, rtt: b64(le), load: b64(load) };
}

/** Decode to [{at, state: 'none'|'fail'|'ok', rtt, load}] */
export function decodeHistory(content) {
  const h = typeof content === 'string' ? JSON.parse(content) : content;
  if (h?.v !== 1 || !(h.interval > 0)) throw new Error('unknown history format');
  const le = unb64(h.rtt), ld = unb64(h.load ?? '');
  const out = [];
  for (let i = 0; i < le.length / 2; i++) {
    const v = le[2 * i] | (le[2 * i + 1] << 8);
    const l = ld[i];
    out.push({ at: h.start + i * h.interval, state: v === 0 ? 'none' : v === 1 ? 'fail' : 'ok', rtt: v >= 2 ? v - 2 : null, load: l !== undefined && l !== 255 ? l : null });
  }
  return out;
}
