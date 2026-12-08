// Console flow against local strfry relays, using the same library calls the page makes.
// 3 relays; operators A (r, x) and B (m); candidate E by operator C.
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { query, publish } from '../../src/net.js';
import { KIND_POLICY, KIND_POLL, KIND_POLL_RESPONSE, latestPolicy, replayMembership, parseProposal } from '../../src/governance.js';
const [R, X, M, E] = process.argv.slice(2);
const keys = { A: generateSecretKey(), B: generateSecretKey(), C: generateSecretKey() };
const pk = Object.fromEntries(Object.entries(keys).map(([k, v]) => [k, getPublicKey(v)]));
const ops = { [R]: pk.A, [X]: pk.A, [M]: pk.B, [E]: pk.C };
const relays = [R, X, M];
let pass = 0, fail = 0;
const check = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); c ? pass++ : fail++; };
const t0 = Math.floor(Date.now() / 1000);
const sign = (who, tpl) => finalizeEvent({ created_at: Math.floor(Date.now() / 1000), content: '', ...tpl }, keys[who]);
const pol = sign('A', { kind: KIND_POLICY, content: 'test', tags: [['d', 'jp-cluster'], ['version', '1'], ['vote-period', '4'], ['member', R], ['member', X], ['member', M]] });
await publish(relays, pol);
const state = async () => {
  const policy = latestPolicy(await query(relays, { kinds: [KIND_POLICY], authors: [pk.A], '#d': ['jp-cluster'] }));
  const polls = await query(relays, { kinds: [KIND_POLL], '#a': [policy.address] });
  const resps = polls.length ? await query(relays, { kinds: [KIND_POLL_RESPONSE], '#e': polls.map((p) => p.id) }) : [];
  return { policy, ...replayMembership(policy, polls, resps, (u) => ops[u] ?? null) };
};
let s = await state();
check(s.policy?.version === 1, 'policy is published and read back');
check(JSON.stringify(s.members) === JSON.stringify([M, R, X].sort()), 'founding members');
const poll = sign('B', { kind: KIND_POLL, content: 'Admit', tags: [['a', s.policy.address], ['action', 'admit', E], ['option', 'yes', 'Yes'], ['option', 'no', 'No'], ['endsAt', String(Math.floor(Date.now() / 1000) + 4)]] });
await publish(relays, poll);
await publish(relays, sign('B', { kind: KIND_POLL_RESPONSE, tags: [['e', poll.id], ['response', 'yes']] }));
await publish(relays, sign('C', { kind: KIND_POLL_RESPONSE, tags: [['e', poll.id], ['response', 'yes']] })); // not a voter
s = await state();
check(s.open.length === 1 && s.open[0].yes === 1 && s.open[0].voters === 2, `open vote: 1 yes of 2 operators (${JSON.stringify(s.open.map((o) => [o.yes, o.voters]))})`);
await publish(relays, sign('A', { kind: KIND_POLL_RESPONSE, tags: [['e', poll.id], ['response', 'yes']] }));
s = await state();
check(s.open[0]?.result === 'passing' && !s.members.includes(E), 'majority reached, but not applied before endsAt');
await new Promise((r) => setTimeout(r, 5500));
s = await state();
check(s.members.includes(E), 'after endsAt the candidate is a member');
check(s.decisions.at(-1)?.result === 'passed', 'decision recorded as passed');
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
