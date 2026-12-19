#!/usr/bin/env node
// rd-cluster-filter: strfry router pluginDown for cluster streams.
// Reads one JSON request per line on stdin, writes one decision per line.
//
//   rd-cluster-filter --cluster <name> [--config <config.json>]
//
// config.filter: { banlistFile?, authorLimit?: {events, seconds}, totalLimit?: {perSec, burst},
//                  ephemeralLimit?: {perSec, burst}, maxEventBytes?, maxTags? }
//   banlistFile: one hex pubkey per line (# comments allowed); re-read on change
//   peers are the router's urls, which cluster-agent writes from mutual peers

import { createInterface } from 'node:readline';
import { readFileSync, statSync } from 'node:fs';
import { decide, AuthorLimiter, TotalLimiter } from '../src/strfry.js';

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const cluster = opt('--cluster');
if (!cluster) {
  process.stderr.write('usage: rd-cluster-filter --cluster <name> [--config <config.json>]\n');
  process.exit(2);
}
const cfgPath = opt('--config') ?? process.env.RD_CONFIG;
const fcfg = cfgPath ? (JSON.parse(readFileSync(cfgPath, 'utf8')).filter ?? {}) : {};
const limit = fcfg.authorLimit ?? { events: 300, seconds: 180 };
const limiter = new AuthorLimiter(limit.events, limit.seconds);
const total = fcfg.totalLimit ? new TotalLimiter(fcfg.totalLimit.perSec, fcfg.totalLimit.burst) : null;
// ephemeral floods (e.g. WebRTC signaling) must not pass from one member to all: default 20/s
const eph = new TotalLimiter(fcfg.ephemeralLimit?.perSec ?? 20, fcfg.ephemeralLimit?.burst);

let banned = new Set();
let banMtime = 0;
function refreshBans() {
  if (!fcfg.banlistFile) return;
  try {
    const m = statSync(fcfg.banlistFile).mtimeMs;
    if (m === banMtime) return;
    banMtime = m;
    banned = new Set(readFileSync(fcfg.banlistFile, 'utf8').split('\n')
      .map((l) => l.replace(/#.*/, '').trim().toLowerCase()).filter((l) => /^[0-9a-f]{64}$/.test(l)));
  } catch { /* keep the old list */ }
}
refreshBans();
setInterval(refreshBans, 10_000).unref();

const rl = createInterface({ input: process.stdin, terminal: false });
rl.on('line', (line) => {
  let req;
  try { req = JSON.parse(line); } catch { return; }
  const id = req?.event?.id ?? '';
  let res;
  try {
    res = decide(req, {
      cluster,
      peers: null,
      isBanned: (pk) => banned.has(pk),
      overLimit: (pk, now) => limiter.hit(pk, now),
      overTotal: total ? () => total.hit(Date.now() / 1000) : undefined,
      overEphemeral: () => eph.hit(Date.now() / 1000),
      maxEventBytes: fcfg.maxEventBytes ?? 131072,
      maxTags: fcfg.maxTags ?? 2000,
    });
  } catch (e) {
    res = { action: 'reject', msg: `error: ${e.message}` };
  }
  process.stdout.write(JSON.stringify({ id, action: res.action, ...(res.msg ? { msg: res.msg } : {}) }) + '\n');
});
