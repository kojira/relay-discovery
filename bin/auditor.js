#!/usr/bin/env node
// rd-auditor: measure other relays from outside and publish the results as
// NIP-66 monitor events signed by this relay's `self` key.
//
//   rd-auditor <config.json> [--once] [--dry-run]
//
// Targets: every relay that publishes an operator report naming one of this
// relay's clusters (members and applicants alike), plus config.audit.extra.
// config.audit: { everySec?: 300, publishEverySec?: 600, stateFile?, extra?: [url] }

import { join, dirname } from 'node:path';
import { finalizeEvent } from 'nostr-tools/pure';
import { loadConfig, loadSecretKey, log } from '../src/config.js';
import { KIND_DISCOVERY, normalizeRelayUrl } from '../src/report.js';
import { buildAuditTags } from '../src/audit.js';
import { probe, AuditStore } from '../src/audit-node.js';
import { query, publish } from '../src/net.js';

const args = process.argv.slice(2);
const cfgPath = args.find((a) => !a.startsWith('--'));
if (!cfgPath) { console.error('usage: rd-auditor <config.json> [--once] [--dry-run]'); process.exit(2); }
const once = args.includes('--once');
const dryRun = args.includes('--dry-run');
let cfg = loadConfig(cfgPath);
const { sk, pk } = loadSecretKey(cfg);
const a = () => cfg.audit ?? {};
const store = new AuditStore(a().stateFile ?? join(dirname(cfgPath), 'audit-state.json'));
const now = () => Math.floor(Date.now() / 1000);

/** Relays to audit: reports that carry one of our cluster names, minus ourselves. */
async function targets() {
  const names = (cfg.clusters ?? []).map((c) => c.name);
  const out = new Set((a().extra ?? []).map(normalizeRelayUrl));
  for (const c of cfg.clusters ?? []) for (const p of c.peers ?? []) out.add(p);
  if (names.length) {
    const evs = await query(cfg.readFrom, { kinds: [KIND_DISCOVERY], '#C': names, since: now() - 86400 });
    for (const e of evs) {
      const d = e.tags.find((t) => t[0] === 'd')?.[1];
      if (!d) continue;
      let u; try { u = normalizeRelayUrl(d); } catch { continue; }
      // the first time any report for this relay is seen; only its own report counts
      if (e.pubkey !== pk) { out.add(u); store.sawReport(u, e.created_at); }
    }
  }
  out.delete(cfg.relayUrl);
  return [...out].sort();
}

async function checkAll() {
  try { cfg = loadConfig(cfgPath); } catch (e) { log(`config not reloaded: ${e.message}`); }
  const list = await targets();
  const results = await Promise.all(list.map((u) => probe(u)));
  for (const r of results) store.add(r);
  store.save();
  const bad = results.filter((r) => !r.ok);
  log(`checked ${results.length}: ${results.length - bad.length} ok` + (bad.length ? `, failed ${bad.map((r) => `${r.url} (${r.error})`).join(', ')}` : ''));
  return list;
}

async function publishAll(list) {
  const t = now();
  for (const u of list) {
    const ev = finalizeEvent({ kind: KIND_DISCOVERY, created_at: t, content: '', tags: buildAuditTags(u, store, t) }, sk);
    if (dryRun) { console.log(JSON.stringify(ev)); continue; }
    const res = await publish(cfg.publishTo, ev);
    const failed = res.filter((r) => !r.ok).length;
    if (failed) log(`audit of ${u} -> ${res.length - failed}/${res.length} relays`);
  }
  if (!dryRun) log(`published audits of ${list.length} relays`);
}

let list = await checkAll();
if (once) { await publishAll(list); process.exit(0); }
let lastPublish = 0;
const tick = async () => {
  try {
    list = await checkAll();
    if (now() - lastPublish >= (a().publishEverySec ?? 600)) { await publishAll(list); lastPublish = now(); }
  } catch (e) { log(`audit round failed: ${e.message}`); }
};
await publishAll(list); lastPublish = now();
setInterval(tick, (a().everySec ?? 300) * 1000);
log(`auditor for ${cfg.relayUrl} as ${pk}`);
