export { measure } from '../src/missed.js';
import { nip19 } from 'nostr-tools';
/** npub, nprofile, hex or name@domain -> hex pubkey */
export async function toPubkey(text) {
  const s = String(text).trim().replace(/^nostr:/i, '');
  if (/^nsec1/i.test(s)) throw new Error('nsec');
  if (/^[0-9a-f]{64}$/i.test(s)) return s.toLowerCase();
  if (/^(npub|nprofile)1/i.test(s)) { try { const d = nip19.decode(s.toLowerCase()); return d.type === 'npub' ? d.data : d.data.pubkey; } catch { throw new Error('bad-id'); } }
  const m = s.match(/^(?:([\w.+-]+)@)?((?:[\w-]+\.)+[a-z]{2,})$/i);
  if (!m) throw new Error('bad-id');
  const name = (m[1] ?? '_').toLowerCase();
  let j; try { j = await (await fetch(`https://${m[2]}/.well-known/nostr.json?name=${encodeURIComponent(name)}`, { signal: AbortSignal.timeout(8000), referrerPolicy: 'no-referrer' })).json(); } catch { throw new Error('nip05'); }
  const p = j?.names?.[name]; if (!/^[0-9a-f]{64}$/.test(p ?? '')) throw new Error('nip05');
  return p;
}
export const npub = (hex) => nip19.npubEncode(hex);
