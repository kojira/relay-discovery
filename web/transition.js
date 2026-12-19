// Browser entry for the transition monitor (bundled to drafts/transition/transition.js).
import { SimplePool } from 'nostr-tools/pool';
export { transitionStats, SOCIAL_KINDS } from '../src/transition.js';
const pool = new SimplePool();

/** One page of events. */
function page(relays, filter, timeoutMs) {
  return new Promise((resolve) => {
    const out = new Map(); let done = false;
    const finish = () => { if (done) return; done = true; try { sub.close(); } catch {} resolve([...out.values()]); };
    const sub = pool.subscribeMany(relays, filter, { onevent: (e) => out.set(e.id, e), oneose: finish });
    setTimeout(finish, timeoutMs);
  });
}

/**
 * Read events between since and until, walking back with `until` so that
 * each request stays under the relays' limit. Stops at maxEvents.
 */
export async function readRange(relays, base, { since, until, step = 500, maxEvents = 50000, onProgress } = {}) {
  const all = new Map();
  let upper = until;
  while (upper > since && all.size < maxEvents) {
    const got = await page(relays, { ...base, since, until: upper, limit: step }, 10000);
    let oldest = upper;
    let added = 0;
    for (const e of got) { if (!all.has(e.id)) { all.set(e.id, e); added++; } if (e.created_at < oldest) oldest = e.created_at; }
    onProgress?.(all.size, oldest);
    if (got.length === 0 || added === 0 || oldest >= upper) break;
    upper = oldest; // events at exactly `oldest` may repeat; the map removes them
    if (got.length < step / 2) upper = oldest - 1;
  }
  return [...all.values()];
}
