// One call for apps: read the public records from a few relays, verify them,
// and decide which relays this user should connect to.
//
//   import { findRelays } from 'relay-discovery/client';
//   const r = await findRelays({ pubkey, readFrom: ['wss://yabu.me/'], cluster: 'jp-cluster', via: 'wss://r.kojira.io/' });
//   if (r) connect(r.relays); else useNip65();
//
// Works in Node (pass `query` from ./net.js) and in browsers (any function
// with the same shape: (urls, filter) => Promise<event[]>).

import { verifyEvent } from 'nostr-tools/pure';
import { KIND_DISCOVERY, KIND_ANNOUNCE, parseReport, normalizeRelayUrl, fetchNip11 as defaultFetchNip11 } from './report.js';
import { KIND_UPTIME_HISTORY, decodeHistory } from './audit.js';
import { clusterMembers } from './cluster.js';
import { KIND_POLICY, KIND_POLL, KIND_POLL_RESPONSE, latestPolicy, replayMembership } from './governance.js';
import { decide, parseTicket, KIND_TICKET } from './assign.js';

const plain = (e) => ({ id: e.id, pubkey: e.pubkey, created_at: e.created_at, kind: e.kind, tags: e.tags, content: e.content, sig: e.sig });

/**
 * @param {object} o
 * @param {string} o.pubkey user's hex pubkey
 * @param {string[]} o.readFrom relays to read the records from (the user's usual relays)
 * @param {(urls:string[], filter:object)=>Promise<object[]>} o.query
 * @param {string} [o.cluster] assign inside this cluster
 * @param {string} [o.policy] the cluster's policy address "31166:<founder>:<name>": members come from
 *   the policy and the votes (governance). Without it, members are the relays linked to `via` by mutual peers.
 * @param {string} [o.via] a relay the app trusts to be in the cluster (peer-based clusters)
 * @param {string} [o.use] default 'social'
 * @param {string} [o.country]
 * @param {number} [o.k]
 * @param {(url:string)=>Promise<object>} [o.fetchNip11]
 * @param {number} [o.now]
 * @returns {Promise<null | {relays:string[], reason:string, candidates:object[], relaxed:boolean, scope:string}>}
 *   null: not enough usable relays; use the NIP-65 relay list as before.
 */
export async function findRelays(o) {
  const now = o.now ?? Math.floor(Date.now() / 1000);
  const use = o.use ?? 'social';
  const scope = o.cluster ?? use;
  const getNip11 = o.fetchNip11 ?? defaultFetchNip11;
  const filter = o.cluster ? { kinds: [KIND_DISCOVERY], '#C': [o.cluster] } : { kinds: [KIND_DISCOVERY], '#U': [use] };
  const [reportEvents, tickets] = await Promise.all([
    o.query(o.readFrom, filter),
    o.query(o.readFrom, { kinds: [KIND_TICKET], authors: [o.pubkey], '#d': [scope] }),
  ]);

  // operator reports: signature valid and signer = NIP-11 self of the relay in d
  const selfOf = new Map();
  const nip11Cache = new Map();
  const nip11 = (url) => {
    if (!nip11Cache.has(url)) nip11Cache.set(url, getNip11(url).catch(() => null));
    return nip11Cache.get(url);
  };
  const reports = [];
  await Promise.all(reportEvents.map(async (ev) => {
    if (!verifyEvent(plain(ev))) return;
    const r = parseReport(ev);
    if (!r.url) return;
    const doc = await nip11(r.url);
    const self = typeof doc?.self === 'string' ? doc.self.toLowerCase() : null;
    if (self !== ev.pubkey) return;
    selfOf.set(r.url, self);
    reports.push(r);
  }));
  if (!reports.length) return null;

  // members, when a cluster is asked for
  let members;
  if (o.cluster && o.policy) {
    // admitted by the votes, and still naming the cluster in its own report
    const named = new Set(reports.filter((r) => r.clusters.has(o.cluster)).map((r) => r.url));
    members = (await policyMembers(o, now, nip11)).filter((u) => named.has(u));
  } else if (o.cluster) {
    const by = new Map();
    for (const r of reports) { const p = by.get(r.url); if (!p || r.createdAt > p.createdAt) by.set(r.url, r); }
    members = clusterMembers(o.cluster, by, normalizeRelayUrl(o.via ?? [...by.keys()][0]));
  }

  const urls = [...new Set(reports.map((r) => r.url))].filter((u) => !members || members.includes(u));
  const signers = [...new Set(urls.map((u) => selfOf.get(u)))];
  const [announces, historyEvents] = await Promise.all([
    o.query(o.readFrom, { kinds: [KIND_ANNOUNCE], authors: signers }),
    o.query(o.readFrom, { kinds: [KIND_UPTIME_HISTORY], '#d': urls }),
  ]);
  const frequency = new Map();
  for (const ev of announces) {
    const f = Number(ev.tags.find((t) => t[0] === 'frequency')?.[1]);
    if (f > 0 && verifyEvent(plain(ev))) frequency.set(ev.pubkey, f);
  }

  // uptime histories: signed by the NIP-11 self of the monitor relay they name
  const histories = new Map();
  await Promise.all(historyEvents.map(async (ev) => {
    if (!verifyEvent(plain(ev))) return;
    let target, monitor;
    try {
      target = normalizeRelayUrl(ev.tags.find((t) => t[0] === 'd')?.[1]);
      monitor = normalizeRelayUrl(ev.tags.find((t) => t[0] === 'monitor')?.[1]);
    } catch { return; }
    const doc = await nip11(monitor);
    if ((typeof doc?.self === 'string' ? doc.self.toLowerCase() : null) !== ev.pubkey) return;
    let slots; try { slots = decodeHistory(ev.content); } catch { return; }
    const list = histories.get(target) ?? [];
    const prev = list.findIndex((h) => h.monitor === ev.pubkey);
    const h = { monitor: ev.pubkey, slots, at: ev.created_at, interval: JSON.parse(ev.content).interval };
    if (prev < 0) list.push(h); else if (list[prev].at < ev.created_at) list[prev] = h;
    histories.set(target, list);
  }));

  let ticket = null;
  for (const ev of tickets) {
    if (ev.pubkey !== o.pubkey || !verifyEvent(plain(ev))) continue;
    const t = parseTicket(ev);
    if (t && (!ticket || t.createdAt > ticket.createdAt)) ticket = t;
  }

  const d = decide({ reports, histories, use, country: o.country, members, now, frequency, pubkey: o.pubkey, scope, k: o.k, ticket });
  return d && { ...d, scope };
}

/** Members of a governed cluster: replay the votes on the policy. */
async function policyMembers(o, now, nip11) {
  const [, founder, name] = o.policy.split(':');
  const policyEvents = (await o.query(o.readFrom, { kinds: [KIND_POLICY], authors: [founder], '#d': [name] }))
    .filter((e) => e.pubkey === founder && verifyEvent(plain(e)));
  const policy = latestPolicy(policyEvents);
  if (!policy) return [];
  const polls = (await o.query(o.readFrom, { kinds: [KIND_POLL], '#a': [policy.address] })).filter((e) => verifyEvent(plain(e)));
  const responses = polls.length
    ? (await o.query(o.readFrom, { kinds: [KIND_POLL_RESPONSE], '#e': polls.map((p) => p.id) })).filter((e) => verifyEvent(plain(e)))
    : [];
  const ops = new Map();
  const relays = new Set(policy.founding);
  for (const p of polls) for (const t of p.tags) if (t[0] === 'action' && t[2]) { try { relays.add(normalizeRelayUrl(t[2])); } catch { /* skip */ } }
  await Promise.all([...relays].map(async (u) => {
    const doc = await nip11(u);
    if (typeof doc?.pubkey === 'string' && /^[0-9a-f]{64}$/i.test(doc.pubkey)) ops.set(u, doc.pubkey.toLowerCase());
  }));
  return replayMembership(policy, polls, responses, (u) => ops.get(u) ?? null, { now }).members;
}
