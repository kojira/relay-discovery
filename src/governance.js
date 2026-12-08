// Cluster governance: policy (kind 31166), proposals (NIP-88 kind 1068) and
// votes (kind 1018). Pure functions: every member runs them on the same public
// events and gets the same member list.

import { normalizeRelayUrl } from './report.js';

export const KIND_POLICY = 31166;
export const KIND_POLL = 1068;
export const KIND_POLL_RESPONSE = 1018;

const num = (v) => (v === undefined || v === null || v === '' ? null : Number(v));

/** Parse a kind 31166 policy event. */
export function parsePolicy(ev) {
  if (ev?.kind !== KIND_POLICY) throw new Error('not a policy event');
  const tag = (n) => ev.tags.find((t) => t[0] === n);
  const all = (n) => ev.tags.filter((t) => t[0] === n);
  const name = tag('d')?.[1];
  if (!name) throw new Error('policy without d');
  const pair = (n) => { const t = tag(n); return t ? { value: num(t[1]), window: num(t[2]) } : null; };
  return {
    address: `${KIND_POLICY}:${ev.pubkey}:${name}`,
    name,
    founder: ev.pubkey,
    version: num(tag('version')?.[1]) ?? 1,
    createdAt: ev.created_at,
    purpose: ev.content,
    maxRelays: num(tag('max-relays')?.[1]),
    minAge: num(tag('min-age')?.[1]),
    minUptime: pair('min-uptime'),
    acceptCountries: all('accept-country').map((t) => t[1]),
    languages: all('l').filter((t) => !t[2] || t[2] === 'ISO-639-1').map((t) => t[1]),
    requireUses: all('require-use').map((t) => t[1]),
    requireNips: all('require-nip').map((t) => Number(t[1])),
    minPubkeyLimit: (() => { const t = tag('min-pubkey-limit'); return t ? { events: num(t[1]), seconds: num(t[2]) } : null; })(),
    minRetention: num(tag('min-retention')?.[1]),
    maxLoad: num(tag('max-load')?.[1]),
    dropUptime: pair('drop-uptime'),
    dropSilence: num(tag('drop-silence')?.[1]),
    votePeriod: num(tag('vote-period')?.[1]) ?? 3 * 86400,
    quorum: tag('quorum')?.[1] ?? 'majority',
    founding: all('member').map((t) => normalizeRelayUrl(t[1])),
  };
}

/** Newest version of a policy among events with the same address. */
export function latestPolicy(events) {
  let best = null;
  for (const ev of events) {
    let p; try { p = parsePolicy(ev); } catch { continue; }
    if (!best || p.version > best.version || (p.version === best.version && p.createdAt > best.createdAt)) best = p;
  }
  return best;
}

/**
 * Check a candidate against the policy requirements.
 * @param {object} policy parsed policy
 * @param {object} c candidate facts
 * @param {object} c.report parsed operator report (see parseReport)
 * @param {object} [c.nip11] NIP-11 document
 * @param {number} [c.firstSeen] unix time of its first operator report
 * @param {number|null} [c.uptime] 0..100 over policy.minUptime.window, measured by members
 * @param {number} [c.now]
 * @returns {{ok:boolean, checks:{name:string, ok:boolean|null, detail:string}[]}}
 *   ok:null means "unknown" (not measured yet), which does not pass.
 */
export function checkRequirements(policy, c) {
  const r = c.report;
  const now = c.now ?? Math.floor(Date.now() / 1000);
  const checks = [];
  const add = (name, ok, detail) => checks.push({ name, ok, detail });
  if (policy.minAge !== null) {
    const age = typeof c.firstSeen === 'number' ? now - c.firstSeen : null;
    add('min-age', age === null ? null : age >= policy.minAge, age === null ? 'unknown' : `${Math.floor(age / 86400)} days`);
  }
  if (policy.minUptime) {
    add('min-uptime', c.uptime === null || c.uptime === undefined ? null : c.uptime >= policy.minUptime.value,
      c.uptime === null || c.uptime === undefined ? 'not measured' : `${c.uptime.toFixed(1)}%`);
  }
  for (const cc of policy.acceptCountries) {
    const ok = r.acceptCountries.length === 0 || r.acceptCountries.includes(cc);
    add(`accept-country ${cc}`, ok, r.acceptCountries.length ? r.acceptCountries.join(',') : 'anywhere');
  }
  for (const lang of policy.languages) {
    const have = r.languages ?? [];
    add(`language ${lang}`, have.length === 0 ? null : have.includes(lang), have.join(',') || 'not declared');
  }
  for (const u of policy.requireUses) {
    add(`use ${u}`, r.uses.accept.includes(u) && !r.uses.refuse.includes(u), r.uses.accept.join(','));
  }
  const nips = new Set([...(r.nips ?? []), ...((c.nip11?.supported_nips) ?? [])]);
  for (const n of policy.requireNips) add(`nip ${n}`, nips.has(n), nips.has(n) ? 'yes' : 'no');
  if (policy.minPubkeyLimit) {
    const l = r.limits.find((x) => x.scope === 'pubkey');
    const need = policy.minPubkeyLimit.events / policy.minPubkeyLimit.seconds;
    add('pubkey limit', l ? l.events / l.seconds >= need : true, l ? `${l.events}/${l.seconds}s` : 'none');
  }
  if (policy.maxLoad !== null) add('load', r.load !== null && r.load < policy.maxLoad, r.load === null ? 'none' : String(r.load));
  const auth = c.nip11?.limitation?.auth_required === true;
  add('no auth required', !auth, auth ? 'auth required' : 'open');
  const hasOps = typeof c.nip11?.pubkey === 'string' && /^[0-9a-f]{64}$/i.test(c.nip11.pubkey);
  add('operator pubkey', hasOps, hasOps ? c.nip11.pubkey.slice(0, 8) : 'missing in NIP-11');
  return { ok: checks.every((x) => x.ok === true), checks };
}

/** Parse a NIP-88 poll that is a cluster proposal for this policy, or null. */
export function parseProposal(ev, policy) {
  if (ev?.kind !== KIND_POLL) return null;
  if (!ev.tags.some((t) => t[0] === 'a' && t[1] === policy.address)) return null;
  const act = ev.tags.find((t) => t[0] === 'action');
  if (!act || !['admit', 'remove'].includes(act[1]) || !act[2]) return null;
  let relay; try { relay = normalizeRelayUrl(act[2]); } catch { return null; }
  const ends = num(ev.tags.find((t) => t[0] === 'endsAt')?.[1]);
  return { id: ev.id, author: ev.pubkey, createdAt: ev.created_at, action: act[1], relay, endsAt: ends ?? ev.created_at + policy.votePeriod };
}

/** Latest response per pubkey before endsAt: Map<pubkey, optionId>. */
export function tallyResponses(proposal, responses) {
  const latest = new Map();
  for (const ev of responses) {
    if (ev.kind !== KIND_POLL_RESPONSE) continue;
    if (!ev.tags.some((t) => t[0] === 'e' && t[1] === proposal.id)) continue;
    if (ev.created_at > proposal.endsAt) continue;
    const prev = latest.get(ev.pubkey);
    if (!prev || ev.created_at > prev.created_at) latest.set(ev.pubkey, ev);
  }
  const out = new Map();
  for (const [pk, ev] of latest) out.set(pk, ev.tags.find((t) => t[0] === 'response')?.[1]);
  return out;
}

/**
 * Replay decisions and return the member list.
 * @param {object} policy parsed policy (latest version)
 * @param {object[]} polls kind 1068 events
 * @param {object[]} responses kind 1018 events
 * @param {(relayUrl:string)=>string|null} operatorOf relay url -> operator pubkey (NIP-11 pubkey)
 * @param {object} [o]
 * @param {number} [o.now]
 * @param {(relayUrl:string, proposal:object)=>boolean} [o.eligible] admit proposals are valid only if
 *        the candidate met the requirements when proposed (checked by the caller)
 * @returns {{members:string[], decisions:object[], open:object[]}}
 */
export function replayMembership(policy, polls, responses, operatorOf, o = {}) {
  const now = o.now ?? Math.floor(Date.now() / 1000);
  let members = new Set(policy.founding);
  const decisions = [];
  const open = [];
  const lastRemoved = new Map();
  const proposals = polls.map((ev) => parseProposal(ev, policy)).filter(Boolean)
    .filter((p) => p.endsAt - p.createdAt <= policy.votePeriod + 60) // cannot stretch the period
    .sort((a, b) => a.endsAt - b.endsAt || a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
  const done = new Set();
  for (const p of proposals) {
    // the member list at the time the proposal was made
    const voters = new Set([...members].map(operatorOf).filter(Boolean));
    const res = { ...p, voters: voters.size, yes: 0, no: 0, result: null, reason: '' };
    const key = `${p.action} ${p.relay}`;
    if (!voters.has(p.author)) { res.result = 'invalid'; res.reason = 'proposer is not an operator of a member'; decisions.push(res); continue; }
    if (p.action === 'admit' && members.has(p.relay)) { res.result = 'invalid'; res.reason = 'already a member'; decisions.push(res); continue; }
    if (p.action === 'remove' && !members.has(p.relay)) { res.result = 'invalid'; res.reason = 'not a member'; decisions.push(res); continue; }
    if (p.action === 'admit' && policy.maxRelays !== null && members.size >= policy.maxRelays) { res.result = 'invalid'; res.reason = 'cluster is full'; decisions.push(res); continue; }
    if (p.action === 'admit' && (lastRemoved.get(p.relay) ?? -Infinity) + policy.votePeriod > p.createdAt) { res.result = 'invalid'; res.reason = 'removed recently'; decisions.push(res); continue; }
    if (p.action === 'admit' && o.eligible && !o.eligible(p.relay, p)) { res.result = 'invalid'; res.reason = 'does not meet the requirements'; decisions.push(res); continue; }
    if (done.has(`${key} ${p.createdAt}`)) continue;
    const votes = tallyResponses(p, responses);
    for (const [pk, opt] of votes) {
      if (!voters.has(pk)) continue;
      if (opt === 'yes') res.yes++; else if (opt === 'no') res.no++;
    }
    const passed = res.yes * 2 > voters.size;
    if (p.endsAt > now) {
      // still open: decided only at endsAt (voters may change their answer until then)
      res.result = passed ? 'passing' : 'open';
      open.push(res);
      continue;
    }
    res.result = passed ? 'passed' : 'rejected';
    decisions.push(res);
    done.add(`${key} ${p.createdAt}`);
    if (passed) {
      members = new Set(members);
      if (p.action === 'admit') members.add(p.relay);
      else { members.delete(p.relay); lastRemoved.set(p.relay, p.endsAt); }
    }
  }
  return { members: [...members].sort(), decisions, open };
}
