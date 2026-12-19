// strfry integration: router config for cluster streams, and the decision
// logic of the cluster-filter plugin (router pluginDown).

import { CLUSTER_TAG } from './cluster.js';

/**
 * What members copy from each other: events whose author addressed them to
 * the cluster with ["C", <name>], ephemeral ones included. Untagged events are
 * not copied: they could be anything, spam included.
 */
export function copyFilter(cluster) {
  return { [`#${CLUSTER_TAG}`]: [cluster] };
}

/** Ephemeral kinds (NIP-01): copied live, with their own rate limit. */
export function isEphemeralKind(kind) {
  return kind >= 20000 && kind < 30000;
}

/** Kinds that only mean something to the relay they were sent to. */
export const RELAY_LOCAL_KINDS = new Set([22242]); // NIP-42 AUTH

const q = (s) => JSON.stringify(s);

/**
 * Render a strfry router config. Streams not managed by us are passed in
 * `extraStreams` as raw text and kept as they are.
 * @param {object} o
 * @param {{name:string, peers:string[]}[]} o.clusters
 * @param {string} o.pluginCmd path of the cluster-filter plugin
 * @param {number} [o.connectionTimeout]
 * @param {string} [o.extraStreams] raw text of other streams
 */
export function renderRouterConfig({ clusters, pluginCmd, connectionTimeout = 20, extraStreams = '' }) {
  const lines = [
    '# Written by relay-discovery cluster-agent. Streams named cluster_* are replaced on every update.',
    `connectionTimeout = ${connectionTimeout}`,
    '',
    'streams {',
  ];
  for (const c of clusters) {
    if (c.peers.length === 0) continue;
    const filter = JSON.stringify(copyFilter(c.name));
    lines.push(`    cluster_${c.name.replace(/-/g, '_')} {`);
    lines.push('        dir = "down"');
    lines.push(`        filter = ${filter}`);
    lines.push(`        pluginDown = ${q(`${pluginCmd} --cluster ${c.name}`)}`);
    lines.push('        urls = [');
    for (const p of c.peers) lines.push(`            ${q(p)}`);
    lines.push('        ]');
    lines.push('    }');
  }
  if (extraStreams.trim()) lines.push(extraStreams.replace(/\s+$/, ''));
  lines.push('}', '');
  return lines.join('\n');
}

/**
 * Decide on one event pulled from a peer.
 * @param {object} req strfry plugin request ({type, event, sourceType, sourceInfo, ...})
 * @param {object} ctx
 * @param {string} ctx.cluster
 * @param {Set<string>} ctx.peers allowed peer urls (normalized)
 * @param {(pubkey:string)=>boolean} ctx.isBanned
 * @param {(pubkey:string, now:number)=>boolean} ctx.overLimit per-author rate limit
 * @param {number} [ctx.maxEventBytes] largest serialized event to accept
 * @param {number} [ctx.maxTags] most tags to accept
 * @param {(now:number)=>boolean} [ctx.overEphemeral] limit on all copied ephemeral events together
 * @param {number} [ctx.now] unix seconds
 * @returns {{action:'accept'|'reject'|'shadowReject', msg?:string}}
 */
export function decide(req, ctx) {
  const ev = req.event;
  if (!ev || typeof ev !== 'object') return { action: 'reject', msg: 'invalid: no event' };
  // Stream: router pull. Sync: `strfry sync` run by cluster-agent with this plugin as writePolicy.
  if (req.sourceType && req.sourceType !== 'Stream' && req.sourceType !== 'Sync') {
    return { action: 'reject', msg: 'blocked: not a cluster stream' };
  }
  if (ctx.peers && req.sourceInfo && !ctx.peers.has(normalize(req.sourceInfo))) {
    return { action: 'shadowReject', msg: 'blocked: not a peer' };
  }
  const tags = Array.isArray(ev.tags) ? ev.tags : [];
  if (!tags.some((t) => t[0] === CLUSTER_TAG && t[1] === ctx.cluster)) {
    return { action: 'shadowReject', msg: 'blocked: not tagged for this cluster' };
  }
  if (RELAY_LOCAL_KINDS.has(ev.kind)) return { action: 'shadowReject', msg: 'blocked: relay-local kind' };
  if (tags.some((t) => t[0] === '-')) return { action: 'shadowReject', msg: 'blocked: protected event' };
  // router and sync write straight to the DB, skipping the relay's own size checks
  if (ctx.maxTags && tags.length > ctx.maxTags) return { action: 'shadowReject', msg: 'invalid: too many tags' };
  if (ctx.maxEventBytes && Buffer.byteLength(JSON.stringify(ev)) > ctx.maxEventBytes) {
    return { action: 'shadowReject', msg: 'invalid: event too large' };
  }
  const now = ctx.now ?? Math.floor(Date.now() / 1000);
  const exp = tags.find((t) => t[0] === 'expiration');
  if (exp && Number(exp[1]) > 0 && Number(exp[1]) <= now) return { action: 'shadowReject', msg: 'blocked: expired' };
  if (ctx.isBanned(ev.pubkey)) return { action: 'shadowReject', msg: 'blocked: pubkey is banned' };
  if (isEphemeralKind(ev.kind) && ctx.overEphemeral && ctx.overEphemeral(now)) {
    return { action: 'shadowReject', msg: 'rate-limited: ephemeral total' };
  }
  if (ctx.overLimit(ev.pubkey, now)) return { action: 'shadowReject', msg: 'rate-limited: author' };
  // all authors together: bounds spam spread over many throwaway keys
  if (ctx.overTotal && ctx.overTotal(now)) return { action: 'shadowReject', msg: 'rate-limited: cluster total' };
  return { action: 'accept' };
}

function normalize(u) {
  try {
    const x = new URL(u);
    if (x.port === '443' && x.protocol === 'wss:') x.port = '';
    if (!x.pathname) x.pathname = '/';
    x.hash = ''; x.search = '';
    return x.toString();
  } catch { return u; }
}

/** Sliding-window counter per author. */
/** Token bucket over all events of a cluster stream. */
export class TotalLimiter {
  constructor(perSec, burst) {
    this.perSec = perSec;
    this.burst = Math.max(1, burst ?? perSec * 10);
    this.tokens = this.burst;
    this.at = null;
  }

  /** Takes one token; true when none is left (over the limit). */
  hit(now) {
    if (this.at !== null) this.tokens = Math.min(this.burst, this.tokens + (now - this.at) * this.perSec);
    this.at = now;
    if (this.tokens < 1) return true;
    this.tokens -= 1;
    return false;
  }
}

export class AuthorLimiter {
  constructor(events, seconds) {
    this.events = events;
    this.seconds = seconds;
    this.hits = new Map();
  }

  /** Records a hit; true when the author is over the limit. */
  hit(pubkey, now) {
    const cutoff = now - this.seconds;
    const arr = (this.hits.get(pubkey) ?? []).filter((t) => t > cutoff);
    arr.push(now);
    this.hits.set(pubkey, arr);
    if (this.hits.size > 100_000) {
      for (const [k, v] of this.hits) if (!v.length || v.at(-1) <= cutoff) this.hits.delete(k);
    }
    return arr.length > this.events;
  }
}
