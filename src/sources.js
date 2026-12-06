// Where the reporter reads the relay's own numbers from.

import { readFile } from 'node:fs/promises';
import { strfrySample, nostrfySample } from './load.js';

/**
 * @param {object} src config.load.source
 *   { type: "strfry", metricsUrl: "http://127.0.0.1:7777/metrics" }
 *   { type: "nostrfy", statsFile: "/path/nostrfy.stats.json" } or { type: "nostrfy", nip11Url: "http://..." }
 */
export async function readSample(src) {
  const at = Date.now();
  if (src.type === 'strfry') {
    const res = await fetch(src.metricsUrl, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`metrics http ${res.status}`);
    return strfrySample(await res.text(), at);
  }
  if (src.type === 'nostrfy') {
    if (src.statsFile) return nostrfySample(JSON.parse(await readFile(src.statsFile, 'utf8')), at);
    const res = await fetch(src.nip11Url, {
      headers: { Accept: 'application/nostr+json' }, signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`nip11 http ${res.status}`);
    return nostrfySample((await res.json()).stats, at);
  }
  throw new Error(`unknown load source: ${src.type}`);
}
