import { readFileSync } from 'node:fs';
import { query } from '../../src/net.js';
import { parseAudit, aggregateAudits } from '../../src/audit.js';
const T = process.argv[2];
const R = ['ws://127.0.0.1:17811/', 'ws://127.0.0.1:17812/'];
const E = 'ws://127.0.0.1:17813/';
const pub = (n) => readFileSync(`${T}/${n}/pub`, 'utf8').trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); c ? pass++ : fail++; };
const view = async (target, window = 3600) => {
  const evs = await query(R, { kinds: [30166], authors: [pub('a'), pub('b')], '#d': [target] });
  const audits = evs.map(parseAudit).filter((a) => a && a.uptime.size);
  // short test: treat a 10-second window as the policy window (auditor publishes 1h; use covered=0 tolerance)
  return { audits, agg: aggregateAudits(audits, { window, now: Math.floor(Date.now() / 1000) }) };
};
await sleep(8000);
let v = await view(E);
check(v.agg.monitors === 2, `both members publish audits of the applicant (${v.agg.monitors})`);
const pct = v.audits.map((a) => a.uptime.get(3600)?.pct);
check(pct.every((p) => p === 100), `applicant up: 100% (${pct})`);
check(v.audits.every((a) => a.seenSince), 'first sighting recorded');
const vb = await view(R[1]);
check(vb.audits.some((a) => a.monitor === pub('a')), 'a audits b');
check(!vb.audits.some((a) => a.monitor === pub('b')), 'b does not audit itself');
// take the applicant down
process.kill(Number(readFileSync(`${T}/e/relay.pid`, 'utf8')), 'SIGTERM');
await sleep(10000);
v = await view(E);
const after = v.audits.map((a) => a.uptime.get(3600)?.pct);
check(after.every((p) => p < 100), `applicant down: uptime drops (${after.map((p) => p.toFixed(0))})`);
const log = readFileSync(`${T}/a/auditor.log`, 'utf8');
check(/failed ws:\/\/127\.0\.0\.1:17813\//.test(log), 'auditor log shows the failed check');
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
