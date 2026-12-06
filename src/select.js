// Relay selection as described in the NIP-66 "Choosing relays" section.

import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { MAX_ACCEPTABLE_LOAD } from './report.js';

/** Hex of sha256(contextId || relayUrl). Lower comes first. */
export function rendezvousScore(contextId, relayUrl) {
  return bytesToHex(sha256(utf8ToBytes(contextId + relayUrl)));
}

/**
 * Filter parsed operator reports down to usable relays.
 * @param {object[]} reports parsed reports (see parseReport)
 * @param {object} q
 * @param {string} q.use
 * @param {string} [q.country] the client's country
 * @param {number} [q.now] unix seconds
 * @param {Map<string,number>} [q.frequency] pubkey -> report frequency (seconds)
 * @param {number} [q.defaultFrequency] used when a relay has no 10166 (default 300)
 */
export function eligible(reports, q) {
  const now = q.now ?? Math.floor(Date.now() / 1000);
  const latest = new Map();
  for (const r of reports) {
    if (!r.url) continue;
    const prev = latest.get(r.url);
    if (!prev || r.createdAt > prev.createdAt) latest.set(r.url, r);
  }
  return [...latest.values()].filter((r) => {
    const freq = q.frequency?.get(r.pubkey) ?? q.defaultFrequency ?? 300;
    if (now - r.createdAt > 2 * freq) return false;
    if (r.load === null || r.load >= MAX_ACCEPTABLE_LOAD) return false;
    if (r.uses.refuse.includes(q.use) || !r.uses.accept.includes(q.use)) return false;
    if (q.country && r.acceptCountries.length > 0 && !r.acceptCountries.includes(q.country)) return false;
    return true;
  });
}

/** Pick `n` relay urls for a context: same context, same relays. */
export function chooseRelays(reports, { contextId, n = 3, ...q }) {
  if (!contextId) throw new Error('contextId is required');
  return eligible(reports, q)
    .map((r) => ({ url: r.url, score: rendezvousScore(contextId, r.url) }))
    .sort((a, b) => (a.score < b.score ? -1 : a.score > b.score ? 1 : 0))
    .slice(0, n)
    .map((x) => x.url);
}
