// Browser entry for the uptime page (bundled to docs/uptime/uptime.js).
import { SimplePool } from 'nostr-tools/pool';
export { KIND_DISCOVERY, verifyOperatorReport, fetchNip11, normalizeRelayUrl } from '../src/report.js';
export { KIND_UPTIME_HISTORY, decodeHistory } from '../src/audit.js';
const pool = new SimplePool();
export function queryOnce(relays, filter, timeoutMs = 8000) {
  return new Promise((resolve) => {
    const out = new Map(); let done = false;
    const finish = () => { if (done) return; done = true; try { sub.close(); } catch {} resolve([...out.values()]); };
    const sub = pool.subscribeMany(relays, filter, { onevent: (e) => out.set(e.id, e), oneose: finish });
    setTimeout(finish, timeoutMs);
  });
}
