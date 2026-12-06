// Scenarios for test/e2e/run.sh. Relays a,b,c start as a triangle in cluster
// "jp-test"; d starts with no peers. Configs are edited at run time to test
// joining and leaving without restarts.
import { generateSecretKey, getPublicKey, finalizeEvent } from 'nostr-tools/pure';
import { readFileSync, writeFileSync } from 'node:fs';
import { publish, query } from '../../src/net.js';
import { KIND_DISCOVERY, verifyOperatorReport, fetchNip11 } from '../../src/report.js';
import { chooseRelays } from '../../src/select.js';

const T = process.argv[2];
const U = { a: 'ws://127.0.0.1:17771/', b: 'ws://127.0.0.1:17772/', c: 'ws://127.0.0.1:17773/', d: 'ws://127.0.0.1:17774/' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};
const has = async (url, id) => (await query([url], { ids: [id] })).length === 1;
/** wait until `fn` is true, up to `ms` */
const until = async (fn, ms = 15_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return true; await sleep(500); }
  return false;
};
const routerUrls = (n) => [...readFileSync(`${T}/${n}/router.conf`, 'utf8').matchAll(/"(ws:\/\/[^"]+)"/g)].map((m) => m[1]);
const setPeers = (n, peers) => {
  const p = `${T}/${n}/rd.json`;
  const c = JSON.parse(readFileSync(p, 'utf8'));
  c.clusters[0].peers = peers;
  writeFileSync(p, JSON.stringify(c, null, 1));
};
const author = generateSecretKey();
const mk = (tags, content, sk = author) => finalizeEvent({ kind: 1, created_at: Math.floor(Date.now() / 1000), tags, content }, sk);

// --- operator reports ---------------------------------------------------
const reportsReady = await until(async () => (await query(Object.values(U), { kinds: [KIND_DISCOVERY] })).length >= 4, 30_000);
check('every relay publishes an operator report', reportsReady);
const evs = await query(Object.values(U), { kinds: [KIND_DISCOVERY] });
const verified = [];
for (const e of evs) { const v = await verifyOperatorReport(e, fetchNip11); if (v.ok) verified.push(v.report); }
check('reports verify against NIP-11 self', verified.length === evs.length, `${verified.length}/${evs.length}`);
const ra = verified.find((r) => r.url === U.a);
check('report carries load, uses, limits, country', ra && ra.load !== null && ra.uses.refuse.includes('bulk') && ra.limits.length === 1 && ra.acceptCountries[0] === 'JP');
const pick1 = chooseRelays(verified, { contextId: 'room-1', use: 'signaling', n: 2, country: 'JP' });
const pick2 = chooseRelays(verified, { contextId: 'room-1', use: 'signaling', n: 2, country: 'JP' });
check('selection is stable for one context', pick1.length === 2 && JSON.stringify(pick1) === JSON.stringify(pick2), pick1.join(' '));
check('selection excludes refused use', chooseRelays(verified, { contextId: 'x', use: 'bulk', n: 3 }).length === 0);
check('selection respects accept-country', chooseRelays(verified, { contextId: 'x', use: 'social', n: 3, country: 'US' }).length === 0);

// --- mutual peering -----------------------------------------------------
const meshed = await until(async () => routerUrls('a').length === 2 && routerUrls('b').length === 2 && routerUrls('c').length === 2, 30_000);
check('a,b,c peer with each other', meshed, `a: ${routerUrls('a').join(' ')}`);
check('one-sided peer (17779) is left out', !routerUrls('a').includes('ws://127.0.0.1:17779/'));
await sleep(2000); // routers connect

// --- copying ------------------------------------------------------------
const tagged = mk([['C', 'jp-test']], 'hello cluster');
await publish([U.a], tagged);
check('tagged event reaches b', await until(() => has(U.b, tagged.id)));
check('tagged event reaches c', await until(() => has(U.c, tagged.id)));
const plain = mk([], 'not for the cluster');
const other = mk([['C', 'other']], 'other cluster');
await publish([U.a], plain); await publish([U.a], other);
await sleep(3000);
check('untagged event stays', !(await has(U.b, plain.id)) && !(await has(U.c, plain.id)));
check('event for another cluster stays', !(await has(U.b, other.id)) && !(await has(U.c, other.id)));

const bannedSk = generateSecretKey();
writeFileSync(`${T}/b/banlist.txt`, `${getPublicKey(bannedSk)}\n`);
await sleep(11_000);
const fromBanned = mk([['C', 'jp-test']], 'from banned', bannedSk);
await publish([U.a], fromBanned);
check('banned on b: still reaches c', await until(() => has(U.c, fromBanned.id)));
// c is a peer of b too, so wait a little longer before saying b never got it
await sleep(3000);
check('banned on b: not stored on b (via a or c)', !(await has(U.b, fromBanned.id)));

const burstSk = generateSecretKey();
for (let i = 0; i < 10; i++) await publish([U.a], mk([['C', 'jp-test']], `burst ${i}`, burstSk));
await sleep(4000);
const onB = (await query([U.b], { authors: [getPublicKey(burstSk)] })).length;
check('per-author limit on pulled events', onB === 5, `b stored ${onB} of 10`);
check('no duplicates', (await query([U.a, U.b, U.c], { ids: [tagged.id] })).length === 1);

// --- joining without restarts -------------------------------------------
setPeers('d', [U.a, U.b]);
await sleep(15_000);
check('d alone naming a,b is not a peer yet', !routerUrls('a').includes(U.d) && routerUrls('d').length === 0);
setPeers('a', [U.b, U.c, U.d]);
setPeers('b', [U.a, U.c, U.d]);
const joined = await until(async () => routerUrls('a').includes(U.d) && routerUrls('b').includes(U.d) && routerUrls('d').length === 2, 40_000);
check('d joins once a and b name it back', joined, `d: ${routerUrls('d').join(' ')}`);
await sleep(2000);
const fromD = mk([['C', 'jp-test']], 'from d');
await publish([U.d], fromD);
check('event written to d reaches c in two hops', await until(() => has(U.c, fromD.id)));

// --- gap filling with sync ----------------------------------------------
// Put events straight into a's DB with `strfry import`: the router only
// streams events that arrive while it is connected, so these reach c only
// through `strfry sync`, which cluster-agent --once runs with the cluster
// filter as the write policy.
const { execFileSync } = await import('node:child_process');
const strfry = JSON.parse(readFileSync(`${T}/a/rd.json`, 'utf8')).strfry.strfryBin;
const gapOk = mk([['C', 'jp-test']], 'gap: tagged');
const gapProt = mk([['C', 'jp-test'], ['-']], 'gap: protected');
const gapBanned = mk([['C', 'jp-test']], 'gap: banned on c', bannedSk);
writeFileSync(`${T}/c/banlist.txt`, `${getPublicKey(bannedSk)}\n`);
// stop c's router (started by run.sh) so these can only arrive through sync
process.kill(Number(readFileSync(`${T}/c/router.pid`, 'utf8')));
await sleep(1000);
execFileSync(strfry, ['--config=strfry.conf', 'import', '--no-verify'], {
  cwd: `${T}/a`, input: [gapOk, gapProt, gapBanned].map((e) => JSON.stringify(e)).join('\n') + '\n', stdio: ['pipe', 'ignore', 'ignore'],
});
await sleep(2000);
const liveCopy = await has(U.c, gapOk.id);
check('with c\'s router stopped, nothing arrives live', !liveCopy);
execFileSync('node', [new URL('../../bin/cluster-agent.js', import.meta.url).pathname, 'rd.json', '--once'], { cwd: `${T}/c`, stdio: 'ignore' });
check('sync fills the gap', await has(U.c, gapOk.id));
check('sync does not copy protected events', !(await has(U.c, gapProt.id)));
check('sync applies the ban list', !(await has(U.c, gapBanned.id)));

// --- leaving without restarts -------------------------------------------
setPeers('d', [U.b]);
const left = await until(async () => !routerUrls('a').includes(U.d) && !routerUrls('d').includes(U.a), 40_000);
check('d drops a: link removed on both sides', left);

const fail = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - fail}/${results.length} passed`);
process.exit(fail ? 1 : 0);
