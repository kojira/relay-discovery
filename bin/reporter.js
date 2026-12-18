#!/usr/bin/env node
// rd-reporter: publish this relay's NIP-66 operator report (kind 30166) and
// announcement (kind 10166) every `frequency` seconds.
//
//   rd-reporter <config.json> [--once] [--dry-run]

import { loadConfig, loadSecretKey, log } from '../src/config.js';
import { readSample } from '../src/sources.js';
import { LoadWindow } from '../src/load.js';
import { signReport, signAnnouncement, fetchNip11 } from '../src/report.js';
import { publish } from '../src/net.js';

const args = process.argv.slice(2);
const cfgPath = args.find((a) => !a.startsWith('--'));
if (!cfgPath) {
  console.error('usage: rd-reporter <config.json> [--once] [--dry-run]');
  process.exit(2);
}
const once = args.includes('--once');
const dryRun = args.includes('--dry-run');
let cfg = loadConfig(cfgPath);
const { sk, pk } = loadSecretKey(cfg);
const sampleEveryMs = (cfg.load?.sampleEverySec ?? 15) * 1000;
const window = new LoadWindow(cfg.load?.caps ?? {}, { windowMs: (cfg.load?.windowSec ?? 300) * 1000 });

let operator = null; // NIP-11 pubkey, published as `p`

async function checkSelf() {
  try {
    const doc = await fetchNip11(cfg.relayUrl);
    if (doc?.self !== pk) log(`WARN: NIP-11 self of ${cfg.relayUrl} is ${doc?.self ?? '(none)'}, not ${pk}. Clients will ignore these reports.`);
    const op = typeof doc?.pubkey === 'string' ? doc.pubkey.toLowerCase() : null;
    const next = op && /^[0-9a-f]{64}$/.test(op) ? op : null;
    if (next !== operator) log(next ? `operator (NIP-11 pubkey): ${next}` : 'NIP-11 has no operator pubkey; reports carry no p tag');
    operator = next;
  } catch (e) {
    log(`WARN: cannot read NIP-11 of ${cfg.relayUrl}: ${e.message}`);
  }
}

async function sample() {
  if (!cfg.load?.source) return;
  try { window.add(await readSample(cfg.load.source)); } catch (e) { log(`sample failed: ${e.message}`); }
}

function currentReport() {
  return {
    url: cfg.relayUrl,
    operator,
    load: window.load(),
    limits: cfg.limits ?? [],
    uses: cfg.uses ?? {},
    acceptCountries: cfg.acceptCountries ?? [],
    languages: cfg.languages ?? [],
    nips: cfg.nips ?? [],
    clusters: cfg.clusters,
  };
}

async function report() {
  // re-read the config so that uses, limits and peers apply without a restart
  try { cfg = loadConfig(cfgPath); } catch (e) { log(`config not reloaded: ${e.message}`); }
  // load caps can change too; they apply to the next samples
  const caps = cfg.load?.caps ?? {};
  if (JSON.stringify(caps) !== JSON.stringify(window.caps)) { log(`load caps changed: ${JSON.stringify(caps)}`); window.caps = caps; }
  await checkSelf(); // NIP-11 may have changed (e.g. operator pubkey added)
  const events = [signReport(currentReport(), sk), signAnnouncement(cfg.frequency, sk)];
  if (dryRun) {
    for (const e of events) console.log(JSON.stringify(e));
    return;
  }
  for (const e of events) {
    const res = await publish(cfg.publishTo, e);
    const bad = res.filter((r) => !r.ok);
    log(`kind ${e.kind} -> ${res.length - bad.length}/${res.length} relays` + (bad.length ? ` failed: ${bad.map((b) => `${b.url} (${b.msg})`).join(', ')}` : ''));
  }
}

await checkSelf();
await sample();
if (once) {
  // take a second sample so that load is known
  await new Promise((r) => setTimeout(r, Math.min(sampleEveryMs, 10_000)));
  await sample();
  await report();
  process.exit(0);
}
setInterval(sample, sampleEveryMs);
// first report after one sampling interval, then every `frequency`
setTimeout(() => {
  report().catch((e) => log(`report failed: ${e.message}`));
  setInterval(() => report().catch((e) => log(`report failed: ${e.message}`)), cfg.frequency * 1000);
}, sampleEveryMs + 1000);
log(`reporter for ${cfg.relayUrl} as ${pk}, every ${cfg.frequency}s`);
