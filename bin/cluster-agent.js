#!/usr/bin/env node
// rd-cluster-agent: find mutual peers from verified operator reports, write
// the strfry router config for them, and periodically reconcile with
// `strfry sync` to fill gaps.
//
//   rd-cluster-agent <config.json> [--once]
//
// config.strfry: { routerConfig, pluginCmd, strfryBin, strfryConfig,
//                  extraStreamsFile?, syncEverySec? }

import { readFile, writeFile, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { loadConfig, log } from '../src/config.js';
import { KIND_DISCOVERY, verifyOperatorReport, fetchNip11 } from '../src/report.js';
import { mutualPeers, CLUSTER_TAG } from '../src/cluster.js';
import { renderRouterConfig } from '../src/strfry.js';
import { query } from '../src/net.js';

const run = promisify(execFile);
const args = process.argv.slice(2);
const cfgPath = args.find((a) => !a.startsWith('--'));
if (!cfgPath) {
  console.error('usage: rd-cluster-agent <config.json> [--once]');
  process.exit(2);
}
const once = args.includes('--once');
let cfg = loadConfig(cfgPath);
const sf = cfg.strfry ?? {};
const checkEveryMs = (cfg.cluster?.checkEverySec ?? cfg.frequency) * 1000;
const syncEveryMs = (sf.syncEverySec ?? 3600) * 1000;
const maxAgeSec = 2 * cfg.frequency;

/** Verified, fresh reports of this relay and every relay it names as a peer. */
async function loadReports() {
  const urls = new Set([cfg.relayUrl]);
  for (const c of cfg.clusters) for (const p of c.peers) urls.add(p);
  // ask each relay for its own report too, so peers need not share a relay
  const events = await query([...new Set([...cfg.readFrom, ...urls])], { kinds: [KIND_DISCOVERY], '#d': [...urls] });
  const now = Math.floor(Date.now() / 1000);
  const nip11Cache = new Map();
  const nip11 = (u) => {
    if (!nip11Cache.has(u)) nip11Cache.set(u, fetchNip11(u).catch(() => null));
    return nip11Cache.get(u);
  };
  const byUrl = new Map();
  for (const ev of events.sort((a, b) => b.created_at - a.created_at)) {
    if (now - ev.created_at > maxAgeSec) continue;
    const v = await verifyOperatorReport(ev, nip11);
    if (!v.ok || byUrl.has(v.report.url)) continue;
    byUrl.set(v.report.url, v.report);
  }
  return byUrl;
}

let current = []; // [{name, peers}]

async function update() {
  // re-read the config so that peers added or removed by the operator apply without a restart
  try { cfg = { ...loadConfig(cfgPath), strfry: cfg.strfry }; } catch (e) { log(`config not reloaded: ${e.message}`); }
  const reports = await loadReports();
  if (!reports.has(cfg.relayUrl)) log(`WARN: no fresh verified report of this relay (${cfg.relayUrl}); is rd-reporter running?`);
  const next = cfg.clusters.map((c) => ({ name: c.name, peers: mutualPeers(cfg.relayUrl, c.name, reports) }));
  // our own report may be missing (first start): fall back to configured peers that name us
  for (const c of next) {
    if (reports.has(cfg.relayUrl)) continue;
    const want = cfg.clusters.find((x) => x.name === c.name).peers;
    c.peers = want.filter((p) => reports.get(p)?.clusters.get(c.name)?.has(cfg.relayUrl)).sort();
  }
  const same = JSON.stringify(next) === JSON.stringify(current);
  for (const c of next) {
    const want = cfg.clusters.find((x) => x.name === c.name).peers;
    const oneSided = want.filter((p) => !c.peers.includes(p));
    log(`cluster ${c.name}: mutual peers [${c.peers.join(', ')}]` + (oneSided.length ? `, not mutual yet [${oneSided.join(', ')}]` : ''));
  }
  if (same) return;
  current = next;
  if (!sf.routerConfig) return;
  const extra = sf.extraStreamsFile && existsSync(sf.extraStreamsFile) ? await readFile(sf.extraStreamsFile, 'utf8') : '';
  const text = renderRouterConfig({ clusters: current, pluginCmd: sf.pluginCmd, extraStreams: extra });
  // write then rename, so the router never reads half a file
  await writeFile(`${sf.routerConfig}.tmp`, text);
  await rename(`${sf.routerConfig}.tmp`, sf.routerConfig);
  log(`wrote ${sf.routerConfig}`);
}

async function syncAll() {
  if (!sf.strfryBin) return;
  for (const c of current) {
    for (const peer of c.peers) {
      const filter = JSON.stringify({ [`#${CLUSTER_TAG}`]: [c.name] });
      try {
        const { stdout, stderr } = await run(sf.strfryBin, [
          ...(sf.strfryConfig ? [`--config=${sf.strfryConfig}`] : []),
          // sync runs the relay's writePolicy plugin, not the router's pluginDown:
          // swap in the cluster filter so that synced events get the same checks
          `--set=relay.writePolicy.plugin=${sf.pluginCmd} --cluster ${c.name}`,
          'sync', peer, '--filter', filter, '--dir', 'down',
        ], { timeout: 30 * 60_000, maxBuffer: 16 << 20 });
        const tail = `${stdout}\n${stderr}`.trim().split('\n').slice(-2).join(' | ');
        log(`sync ${c.name} <- ${peer}: ok ${tail}`);
      } catch (e) {
        log(`sync ${c.name} <- ${peer}: failed ${String(e.message).split('\n')[0]}`);
      }
    }
  }
}

await update();
if (once) {
  await syncAll();
  process.exit(0);
}
setInterval(() => update().catch((e) => log(`update failed: ${e.message}`)), checkEveryMs);
setTimeout(() => {
  syncAll();
  setInterval(syncAll, syncEveryMs);
}, 60_000);
log(`cluster-agent for ${cfg.relayUrl}`);
