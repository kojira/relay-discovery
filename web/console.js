// Browser entry for the operator console (bundled to docs/console/console.js).
import { SimplePool } from 'nostr-tools/pool';
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { BunkerSigner, parseBunkerInput } from 'nostr-tools/nip46';
import { npubEncode, decode as nip19decode } from 'nostr-tools/nip19';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';
export * from '../src/report.js';
export * from '../src/cluster.js';
export * from '../src/governance.js';
export * from '../src/audit.js';
export { finalizeEvent, generateSecretKey, getPublicKey, BunkerSigner, parseBunkerInput, npubEncode, nip19decode, bytesToHex, hexToBytes };

const pool = new SimplePool();

/** Query relays once, resolve with all events at EOSE (or timeout). */
export function queryOnce(relays, filter, timeoutMs = 8000) {
  return new Promise((resolve) => {
    const out = new Map();
    let done = false;
    const finish = () => { if (done) return; done = true; try { sub.close(); } catch {} resolve([...out.values()]); };
    const sub = pool.subscribeMany(relays, filter, { onevent: (e) => out.set(e.id, e), oneose: finish });
    setTimeout(finish, timeoutMs);
  });
}

/** Publish to relays; resolve with the number of relays that accepted. */
export async function publish(relays, ev) {
  const rs = await Promise.allSettled(pool.publish(relays, ev));
  return rs.filter((r) => r.status === 'fulfilled').length;
}
