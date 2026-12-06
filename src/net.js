// Small relay client helpers (publish, query) on nostr-tools.

import WebSocket from 'ws';
import { Relay, useWebSocketImplementation } from 'nostr-tools/relay';

// Node's built-in WebSocket loops on errors inside nostr-tools when a relay
// is unreachable; the ws package does not.
useWebSocketImplementation(WebSocket);

const CONNECT_TIMEOUT_MS = 8000;
const connect = (url) => Relay.connect(url, { connectionTimeout: CONNECT_TIMEOUT_MS });

/** Publish one event to each url. Returns [{url, ok, msg}]. */
export async function publish(urls, event, { timeoutMs = 10_000 } = {}) {
  return Promise.all(urls.map(async (url) => {
    let relay;
    try {
      relay = await connect(url);
      relay.publishTimeout = timeoutMs;
      const msg = await relay.publish(event);
      return { url, ok: true, msg };
    } catch (e) {
      return { url, ok: false, msg: String(e?.message ?? e) };
    } finally {
      try { relay?.close(); } catch { /* ignore */ }
    }
  }));
}

/** Query events matching `filter` from all urls, deduplicated by id. */
export async function query(urls, filter, { timeoutMs = 8000 } = {}) {
  const byId = new Map();
  await Promise.all(urls.map(async (url) => {
    let relay;
    try {
      relay = await connect(url);
      await new Promise((resolve) => {
        const t = setTimeout(resolve, timeoutMs);
        const sub = relay.subscribe([filter], {
          onevent: (e) => byId.set(e.id, e),
          oneose: () => { clearTimeout(t); sub.close(); resolve(); },
        });
      });
    } catch { /* unreachable relay: skip */ } finally {
      try { relay?.close(); } catch { /* ignore */ }
    }
  }));
  return [...byId.values()];
}
