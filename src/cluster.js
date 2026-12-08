// Relay clusters (NIP-XX): mutual peering, membership, and the tag `C`.

export const CLUSTER_TAG = 'C';

/**
 * Mutual peers of `self` in `cluster`.
 * @param {string} selfUrl normalized url of this relay
 * @param {string} cluster
 * @param {Map<string, object>} reportsByUrl url -> parsed operator report (verified)
 * @returns {string[]} peer urls, both sides naming each other
 */
export function mutualPeers(selfUrl, cluster, reportsByUrl) {
  const mine = reportsByUrl.get(selfUrl)?.clusters.get(cluster);
  if (!mine) return [];
  const out = [];
  for (const peer of mine) {
    if (peer === selfUrl) continue;
    const theirs = reportsByUrl.get(peer)?.clusters.get(cluster);
    if (theirs?.has(selfUrl)) out.push(peer);
  }
  return out.sort();
}

/** All mutual edges of a cluster: Map<url, Set<url>>. */
export function clusterGraph(cluster, reportsByUrl) {
  const g = new Map();
  for (const url of reportsByUrl.keys()) {
    const peers = mutualPeers(url, cluster, reportsByUrl);
    if (peers.length) g.set(url, new Set(peers));
  }
  return g;
}

/**
 * Members of the cluster connected to `via`: relays reachable from `via`
 * through mutual peer links. A relay that no current member names back is
 * not reached, so only the members decide who joins.
 */
export function clusterMembers(cluster, reportsByUrl, via) {
  const g = clusterGraph(cluster, reportsByUrl);
  if (!g.has(via)) return [];
  const seen = new Set([via]);
  const stack = [via];
  while (stack.length) {
    for (const p of g.get(stack.pop()) ?? []) {
      if (!seen.has(p)) { seen.add(p); stack.push(p); }
    }
  }
  return [...seen].sort();
}

/** Names of clusters an event asks to be spread in. */
export function eventClusters(event) {
  return event.tags.filter((t) => t[0] === CLUSTER_TAG && typeof t[1] === 'string').map((t) => t[1]);
}

/** Add the cluster tag to an unsigned event template. */
export function tagForCluster(template, cluster) {
  if (eventClusters(template).includes(cluster)) return template;
  return { ...template, tags: [...template.tags, [CLUSTER_TAG, cluster]] };
}
