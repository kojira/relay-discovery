// Transition monitor: how many of the events that members receive are
// addressed to the cluster (["C", <name>]). Operators use it to decide when
// the transition period can end (JP-09). Pure functions.

import { CLUSTER_TAG } from './cluster.js';

/** Kinds people write; the share is measured over these by default. */
export const SOCIAL_KINDS = [0, 1, 3, 5, 6, 7, 16, 10002];

const clientOf = (ev) => {
  const t = ev.tags.find((x) => x[0] === 'client' && typeof x[1] === 'string' && x[1]);
  return t ? t[1].slice(0, 64) : '(なし)';
};

/**
 * @param {object[]} events deduplicated events
 * @param {object} o
 * @param {string} o.cluster
 * @param {number[]} [o.kinds]
 * @param {number} [o.bucket] seconds per time bucket (default 86400)
 * @returns {{total:number, tagged:number, share:number|null,
 *   authors:{total:number, tagging:number, share:number|null},
 *   byClient:{client:string, total:number, tagged:number, share:number}[],
 *   byKind:{kind:number, total:number, tagged:number}[],
 *   series:{at:number, total:number, tagged:number}[]}}
 */
export function transitionStats(events, { cluster, kinds = SOCIAL_KINDS, bucket = 86400 }) {
  const ks = new Set(kinds);
  const clients = new Map(), byKind = new Map(), series = new Map();
  const authors = new Map(); // pubkey -> tagged at least once
  let total = 0, tagged = 0;
  for (const ev of events) {
    if (!ks.has(ev.kind)) continue;
    const t = ev.tags.some((x) => x[0] === CLUSTER_TAG && x[1] === cluster);
    total++; if (t) tagged++;
    const c = clientOf(ev);
    const cs = clients.get(c) ?? { client: c, total: 0, tagged: 0 };
    cs.total++; if (t) cs.tagged++; clients.set(c, cs);
    const kk = byKind.get(ev.kind) ?? { kind: ev.kind, total: 0, tagged: 0 };
    kk.total++; if (t) kk.tagged++; byKind.set(ev.kind, kk);
    const b = Math.floor(ev.created_at / bucket) * bucket;
    const ss = series.get(b) ?? { at: b, total: 0, tagged: 0 };
    ss.total++; if (t) ss.tagged++; series.set(b, ss);
    authors.set(ev.pubkey, (authors.get(ev.pubkey) ?? false) || t);
  }
  const tagging = [...authors.values()].filter(Boolean).length;
  return {
    total, tagged, share: total ? tagged / total : null,
    authors: { total: authors.size, tagging, share: authors.size ? tagging / authors.size : null },
    byClient: [...clients.values()].map((x) => ({ ...x, share: x.tagged / x.total })).sort((a, b) => b.total - a.total),
    byKind: [...byKind.values()].sort((a, b) => a.kind - b.kind),
    series: [...series.values()].sort((a, b) => a.at - b.at),
  };
}
