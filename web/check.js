// Browser entry for the operator report checker (bundled to docs/check/check.js).
import { SimplePool } from 'nostr-tools/pool';
import { KIND_DISCOVERY, KIND_ANNOUNCE, verifyOperatorReport, fetchNip11, normalizeRelayUrl } from '../src/report.js';
import { clusterMembers, clusterGraph } from '../src/cluster.js';
import { chooseRelays } from '../src/select.js';

export { KIND_DISCOVERY, KIND_ANNOUNCE, verifyOperatorReport, fetchNip11, normalizeRelayUrl, clusterMembers, clusterGraph, chooseRelays };

/** Query relays once, resolve with all events at EOSE (or timeout). */
export function queryOnce(relays, filter, timeoutMs = 8000) {
  const pool = new SimplePool();
  return new Promise((resolve) => {
    const out = new Map();
    let done = false;
    const finish = () => { if (done) return; done = true; try { sub.close(); } catch {} pool.close(relays); resolve([...out.values()]); };
    const sub = pool.subscribeMany(relays, filter, {
      onevent: (e) => out.set(e.id, e),
      oneose: finish,
    });
    setTimeout(finish, timeoutMs);
  });
}
