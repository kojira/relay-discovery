// Node-only part of the audits: probing relays and keeping the local history.

import WebSocket from 'ws';
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { KIND_DISCOVERY } from './report.js';

/**
 * One check: open a WebSocket and read (REQ until EOSE). Never writes.
 * @returns {Promise<{url,at,ok,open,read,authRequired,rttOpen,rttRead,error}>}
 */
export function probe(url, { timeoutMs = 10_000 } = {}) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const out = { url, at: Math.floor(t0 / 1000), ok: false, open: false, read: false, authRequired: false, rttOpen: null, rttRead: null, error: null };
    let ws, tRead, finished = false;
    const done = (err) => {
      if (finished) return;
      finished = true;
      if (err && !out.error) out.error = String(err);
      out.ok = out.open && out.read;
      clearTimeout(timer);
      try { ws?.terminate(); } catch { /* ignore */ }
      resolve(out);
    };
    const timer = setTimeout(() => done('timeout'), timeoutMs);
    try { ws = new WebSocket(url, { handshakeTimeout: timeoutMs }); } catch (e) { done(e.message); return; }
    ws.on('open', () => {
      out.open = true;
      out.rttOpen = Date.now() - t0;
      tRead = Date.now();
      ws.send(JSON.stringify(['REQ', 'rd-audit', { kinds: [KIND_DISCOVERY], '#d': [url], limit: 1 }]));
    });
    ws.on('message', (m) => {
      let d; try { d = JSON.parse(m); } catch { return; }
      if (d[0] === 'EOSE' && d[1] === 'rd-audit') {
        out.read = true;
        out.rttRead = Date.now() - tRead;
        done();
      } else if (d[0] === 'CLOSED' && d[1] === 'rd-audit') {
        if (String(d[2] ?? '').startsWith('auth-required')) out.authRequired = true;
        done(`closed: ${d[2] ?? ''}`);
      }
    });
    ws.on('error', (e) => done(e.message));
    ws.on('close', () => done('closed'));
  });
}

/** Local history of checks, kept by each auditor. */
export class AuditStore {
  constructor(file, { keepSec = 8 * 86400 } = {}) {
    this.file = file;
    this.keepSec = keepSec;
    this.state = { probes: {}, firstSeen: {} };
    if (file && existsSync(file)) {
      try { this.state = JSON.parse(readFileSync(file, 'utf8')); } catch { /* start fresh */ }
    }
    this.state.probes ??= {};
    this.state.firstSeen ??= {};
  }

  add(result) {
    const arr = (this.state.probes[result.url] ??= []);
    arr.push([result.at, result.ok ? 1 : 0, result.rttOpen ?? -1, result.rttRead ?? -1, Number.isFinite(result.load) ? result.load : -1]);
    const cutoff = result.at - this.keepSec;
    while (arr.length && arr[0][0] < cutoff) arr.shift();
  }

  sawReport(url, at) {
    if (!this.state.firstSeen[url]) this.state.firstSeen[url] = at;
  }

  /** {pct, covered, checks} over the last windowSec, or null without checks. */
  uptime(url, windowSec, now) {
    const arr = (this.state.probes[url] ?? []).filter((p) => p[0] > now - windowSec && p[0] <= now);
    if (!arr.length) return null;
    const ok = arr.reduce((n, p) => n + p[1], 0);
    return { pct: (ok / arr.length) * 100, covered: now - arr[0][0], checks: arr.length };
  }

  last(url) { const a = this.state.probes[url]; return a?.length ? a[a.length - 1] : null; }

  save() {
    if (!this.file) return;
    writeFileSync(`${this.file}.tmp`, JSON.stringify(this.state));
    renameSync(`${this.file}.tmp`, this.file);
  }
}

