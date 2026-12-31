// Which people I follow post to places I do not read, and who may not see my posts.
// Works in browsers and Node 22+ (global WebSocket). Read-only: it never publishes or asks for a secret key.
import { verifyEvent } from 'nostr-tools/pure';

export const PROFILE_RELAYS = ['wss://purplepag.es', 'wss://directory.yabu.me', 'wss://yabu.me'];
export const SEARCH_RELAYS = ['wss://yabu.me', 'wss://relay.ditto.pub', 'wss://relay.primal.net', 'wss://nos.lol'];
export const LIMITS = { follows: 1000, posts: 10, myPosts: 20, extraSearch: 6, reverseRelays: 60, settle: 600 };
const PRIVATE = /^(localhost|.*\.(local|localhost|internal|onion|lan)|0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|\[)/i;

/** Normalised wss:// URL, or null when it is not a public relay address. */
export function relayUrl(text) {
  try {
    const u = new URL(String(text).trim());
    if (u.protocol !== 'wss:' || u.username || u.password || PRIVATE.test(u.hostname) || !u.hostname.includes('.')) return null;
    return (u.origin.replace(/^https/, 'wss') + u.pathname + u.search).replace(/\/+$/, '');
  } catch { return null; }
}
export function relayList(event) {
  const read = new Set(), write = new Set();
  for (const t of event?.tags ?? []) {
    if (t[0] !== 'r') continue;
    const u = relayUrl(t[1]); if (!u) continue;
    if (t[2] !== 'write') read.add(u);
    if (t[2] !== 'read') write.add(u);
  }
  return { read: [...read], write: [...write] };
}
export const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
async function each(list, n, fn) { const q = [...list]; await Promise.all(Array.from({ length: Math.min(n, q.length) }, async () => { while (q.length) await fn(q.shift()); })); }

/** One connection per relay. A relay that fails once is reported as failed, never as "has nothing". */
export class Pool {
  constructor({ signal, WebSocketImpl = globalThis.WebSocket, timeout = 15000 } = {}) { this.all = new Map(); this.failed = new Map(); this.WS = WebSocketImpl; this.timeout = timeout; this.signal = signal; this.n = 0; this.bytes = 0; this.closes = []; }
  open(url) {
    if (!this.all.has(url)) this.all.set(url, new Promise((ok, ng) => {
      const ws = new this.WS(url), subs = new Map(), t = setTimeout(() => { ng(new Error('timeout')); ws.close(); }, 8000);
      const lost = () => { clearTimeout(t); ng(new Error('connection failed')); for (const s of [...subs.values()]) s.end(new Error('disconnected')); };
      const closed = (e) => { this.closes.push([url, e.code, e.reason]); lost(); };
      ws.onopen = () => { clearTimeout(t); ok({ ws, subs, busy: Promise.resolve() }); };
      ws.onerror = lost; ws.onclose = closed;
      ws.onmessage = ({ data }) => {
        if (typeof data !== 'string') return;
        this.bytes += data.length;
        let m; try { m = JSON.parse(data); } catch { return; }
        const s = Array.isArray(m) && subs.get(m[1]); if (!s) return;
        if (m[0] === 'EVENT' && m[2] && typeof m[2].id === 'string' && Array.isArray(m[2].tags)) s.got.push(m[2]);
        else if (m[0] === 'EOSE') s.end();
        else if (m[0] === 'CLOSED') s.end(new Error(String(m[2] ?? 'closed')));
      };
    }));
    return this.all.get(url);
  }
  /** Events for the filters, or null when the relay could not answer. */
  async query(url, filters) {
    if (this.failed.has(url)) return null;
    for (let turn = 0, again = true; ; turn++) {
      let c = null;
      try {
        if (this.signal?.aborted) throw new Error('stopped');
        const used = this.open(url); c = await used; c.from = used;
        const mine = c.busy.then(() => new Promise((ok, ng) => {
          if (c.ws.readyState !== 1) return ng(new Error('disconnected'));
          const id = 'm' + this.n++, got = [];
          const end = (e) => { clearTimeout(t); c.subs.delete(id); if (c.ws.readyState === 1 && !/closed/.test(e?.message)) c.ws.send(JSON.stringify(['CLOSE', id])); e ? ng(e) : ok(got); };
          const t = setTimeout(() => end(new Error('timeout')), this.timeout);
          c.subs.set(id, { got, end });
          c.ws.send(JSON.stringify(['REQ', id, ...filters]));
        }));
        c.busy = mine.catch(() => {});
        return await mine;
      } catch (e) {
        if (/rate-limit|too fast|slow down/i.test(e.message) && turn < 3) { await new Promise((r) => setTimeout(r, 2000 * (turn + 1))); continue; }
        // A connection that had worked may drop when the network changes: reconnect once.
        if (e.message === 'disconnected' && again && !this.signal?.aborted) { again = false; if (this.all.get(url) === c?.from) this.all.delete(url); await new Promise((r) => setTimeout(r, 1000)); continue; }
        this.failed.set(url, e.message); return null;
      }
    }
  }
  close() { for (const p of this.all.values()) p.then((c) => c.ws.close(), () => {}); }
}

const valid = (e) => { try { return verifyEvent(e); } catch { return false; } };
async function newest(pool, kind, authors, extra = {}, relays = PROFILE_RELAYS) { // `extra` with one relay after another: large lists are fetched once
  if (Object.keys(extra).length && relays.length > 1) {
    const out = new Map(); for (const u of relays) for (const [p, e] of await newest(pool, kind, authors.filter((a) => !out.has(a)), extra, [u])) out.set(p, e); return out;
  }
  const by = new Map(), want = new Set(authors);
  await Promise.all(relays.map(async (u) => {
    for (const a of chunks(authors, 100)) for (const e of await pool.query(u, [{ kinds: [kind], authors: a, ...extra }]) ?? []) {
      if (e.kind === kind && want.has(e.pubkey)) { if (!by.has(e.pubkey)) by.set(e.pubkey, new Map()); by.get(e.pubkey).set(e.id, e); }
    }
  }));
  const out = new Map();
  for (const [p, m] of by) { const e = [...m.values()].sort((a, b) => b.created_at - a.created_at).find(valid); if (e) out.set(p, e); }
  return out;
}

/** Ids among `posts` that their authors asked to delete (NIP-09) or that a request to vanish covers (NIP-62). */
export function deletedIds(posts, requests) {
  const own = new Map(posts.map((p) => [p.id, p])), out = new Set();
  for (const r of requests) {
    if (r.kind === 5) for (const t of r.tags) { if (t[0] === 'e' && own.get(t[1])?.pubkey === r.pubkey) out.add(t[1]); }
    if (r.kind === 62 && r.tags.some((t) => t[0] === 'relay' && t[1] === 'ALL_RELAYS')) for (const p of posts) if (p.pubkey === r.pubkey && p.created_at <= r.created_at) out.add(p.id);
  }
  return out;
}
async function dropDeleted(pool, posts, relays) {
  if (!posts.length) return new Set();
  const req = new Map(), authors = [...new Set(posts.map((p) => p.pubkey))];
  await Promise.all(relays.map(async (u) => {
    for (const c of chunks(posts.map((p) => p.id), 100)) for (const e of await pool.query(u, [{ kinds: [5], '#e': c }]) ?? []) req.set(e.id, e);
    for (const c of chunks(authors, 100)) for (const e of await pool.query(u, [{ kinds: [62], authors: c }]) ?? []) req.set(e.id, e);
  }));
  return deletedIds(posts, [...req.values()].filter(valid));
}

/** Newest posts per author. `where` maps post id -> relays known to hold it. */
async function recent(pool, plan, { since, until, limit }, where, tick = () => {}) {
  const posts = new Map();
  await Promise.all([...plan].map(async ([u, authors]) => {
    const want = new Set(authors);
    for (const c of chunks(authors, 10)) {
      for (const e of await pool.query(u, c.map((a) => ({ kinds: [1], authors: [a], since, until, limit }))) ?? []) {
        if (e.kind !== 1 || !want.has(e.pubkey) || e.created_at < since || e.created_at > until) continue;
        if (!posts.has(e.id)) posts.set(e.id, e);
        if (!where.has(e.id)) where.set(e.id, new Set());
        where.get(e.id).add(u);
      }
      tick();
    }
  }));
  const now = Date.now() / 1000, by = new Map();
  for (const e of posts.values()) {
    const x = e.tags.find((t) => t[0] === 'expiration'); if (x && Number(x[1]) <= now) continue;
    if (!by.has(e.pubkey)) by.set(e.pubkey, []); by.get(e.pubkey).push(e);
  }
  for (const l of by.values()) l.sort((a, b) => b.created_at - a.created_at);
  return by;
}
async function locate(pool, url, posts, where) {
  for (const c of chunks(posts.filter((p) => !where.get(p.id)?.has(url)).map((p) => p.id), 100)) {
    const got = await pool.query(url, [{ ids: c }]); if (!got) return false;
    const want = new Set(c);
    for (const e of got) if (want.has(e.id)) { if (!where.has(e.id)) where.set(e.id, new Set()); where.get(e.id).add(url); }
  }
  return !pool.failed.has(url);
}

/** How many of `posts` are on none of `relays`. */
export function missing(posts, relays, where) { return posts.filter((p) => !relays.some((u) => where.get(p.id)?.has(u))); }

export function profile(event) {
  let j = {}; try { j = JSON.parse(event?.content ?? '{}') ?? {}; } catch { /* broken profile */ }
  const s = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 80) : '');
  let picture = null; try { const u = new URL(j.picture); if (u.protocol === 'https:' && !PRIVATE.test(u.hostname)) picture = u.href; } catch { /* none */ }
  return { display: s(j.display_name), name: s(j.name), picture };
}

/**
 * @param me hex pubkey  @param readRelays overrides the published list  @param step progress callback (label, ratio)
 * @returns { unseen, unseenBy, ... } see docs/missed
 */
export async function measure({ me, days = 7, readRelays = null, step = () => {}, signal, WebSocketImpl }) {
  const pool = new Pool({ signal, WebSocketImpl }), stop = () => { if (signal?.aborted) throw new Error('stopped'); };
  try {
    step('自分のフォローとリレー一覧を読み込んでいます', 0.02);
    const [f, l] = await Promise.all([newest(pool, 3, [me]), newest(pool, 10002, [me])]); stop();
    const all = [...new Set((f.get(me)?.tags ?? []).filter((t) => t[0] === 'p' && /^[0-9a-f]{64}$/.test(t[1] ?? '')).map((t) => t[1]))].filter((p) => p !== me);
    if (!all.length) throw new Error('no-follows');
    const mine = relayList(l.get(me)), read = readRelays?.length ? readRelays : mine.read;
    if (!read.length) throw new Error('no-relays');
    const follows = all.slice(-LIMITS.follows), until = Math.floor(Date.now() / 1000) - LIMITS.settle, since = until - days * 86400;

    step(`フォロー中の${follows.length}人のプロフィールとリレー一覧を読み込んでいます`, 0.08);
    const [k0, k10002, k3] = await Promise.all([newest(pool, 0, [me, ...follows]), newest(pool, 10002, follows), newest(pool, 3, follows, { '#p': [me] }, PROFILE_RELAYS.slice(0, 2))]); stop();
    const lists = new Map(follows.map((p) => [p, relayList(k10002.get(p))]));

    // Where to look for their posts: a few large relays for everyone, plus popular write relays for the people who list them.
    const uses = new Map(); for (const p of follows) for (const u of lists.get(p).write) uses.set(u, (uses.get(u) ?? 0) + 1);
    const plan = new Map(SEARCH_RELAYS.map((u) => [u, follows]));
    for (const [u] of [...uses].filter(([u]) => !plan.has(u)).sort((a, b) => b[1] - a[1]).slice(0, LIMITS.extraSearch)) plan.set(u, follows.filter((p) => lists.get(p).write.includes(u)));
    const where = new Map(), total = [...plan.values()].reduce((t, a) => t + Math.ceil(a.length / 10), 0); let done = 0;
    step('フォロー相手の最近の投稿を集めています', 0.15);
    const [by, my] = await Promise.all([
      recent(pool, plan, { since, until, limit: LIMITS.posts }, where, () => step('フォロー相手の最近の投稿を集めています', 0.15 + 0.4 * ++done / total)),
      recent(pool, new Map([...new Set([...SEARCH_RELAYS, ...mine.write])].map((u) => [u, [me]])), { since, until, limit: LIMITS.myPosts }, where),
    ]); stop();
    if (SEARCH_RELAYS.every((u) => pool.failed.has(u))) throw new Error('search-failed');
    const sample = new Map([...by].map(([p, v]) => [p, v.slice(0, LIMITS.posts)])), posts = [...sample.values()].flat();

    step('自分の読み込み先に投稿があるか調べています', 0.58);
    const ok = new Set(); await Promise.all(read.map(async (u) => { if (await locate(pool, u, posts, where)) ok.add(u); })); stop();
    if (!ok.size) throw new Error('read-failed');
    const readOk = [...ok];

    step('削除された投稿を除いています', 0.72);
    const absent = missing(posts, readOk, where), myAll = (my.get(me) ?? []).slice(0, LIMITS.myPosts);
    const gone = await dropDeleted(pool, [...absent, ...myAll], [...SEARCH_RELAYS.slice(0, 3), ...mine.write.filter((u) => !SEARCH_RELAYS.includes(u)).slice(0, 2)]); stop();
    const bad = new Set(absent.filter((p) => !gone.has(p.id) && !valid(p)).map((p) => p.id));
    const person = (p) => ({ pubkey: p, ...profile(k0.get(p)), mutual: k3.get(p)?.tags.some((t) => t[0] === 'p' && t[1] === me) ?? false, hasList: k10002.has(p), ...lists.get(p) });
    const unseen = [];
    for (const [p, v] of sample) {
      const live = v.filter((e) => !gone.has(e.id) && !bad.has(e.id)), miss = missing(live, readOk, where); if (!live.length) continue;
      const count = (us) => us.map((u) => ({ url: u, n: live.filter((e) => where.get(e.id)?.has(u)).length }));
      const found = new Map(); for (const e of miss) for (const u of where.get(e.id)) found.set(u, (found.get(u) ?? 0) + 1);
      unseen.push({ ...person(p), total: live.length, missing: miss.length, shared: count(lists.get(p).write.filter((u) => ok.has(u))), found: [...found].sort((a, b) => b[1] - a[1]).map(([url, n]) => ({ url, n })) });
    }

    // The other direction: are my posts on the relays they read?
    const myPosts = myAll.filter((e) => !gone.has(e.id) && valid(e)), friends = follows.map(person).filter((x) => x.mutual), unseenBy = []; let noList = 0, unknown = 0;
    if (myPosts.length) {
      const votes = new Map(); for (const x of friends) for (const u of x.read) votes.set(u, (votes.get(u) ?? 0) + 1);
      const urls = [...votes].sort((a, b) => b[1] - a[1]).slice(0, LIMITS.reverseRelays).map(([u]) => u), okay = new Set(); let n = 0;
      await each(urls, 12, async (u) => { if (await locate(pool, u, myPosts, where)) okay.add(u); step('相手の読み込み先に自分の投稿があるか調べています', 0.78 + 0.21 * ++n / urls.length); }); stop();
      for (const x of friends) {
        if (!x.read.length) { noList++; continue; }
        const miss = missing(myPosts, x.read.filter((u) => okay.has(u)), where), left = x.read.filter((u) => !okay.has(u));
        if (miss.length && left.length) { unknown++; continue; } // an unchecked relay might hold them
        unseenBy.push({ ...x, total: myPosts.length, missing: miss.length });
      }
    }
    const order = (a, b) => b.missing / b.total - a.missing / a.total || b.missing - a.missing || b.mutual - a.mutual;
    step('完了', 1);
    return { me: { pubkey: me, ...profile(k0.get(me)) }, days, followCount: all.length, checkedFollows: follows.length, quiet: follows.length - unseen.length, read, readFailed: read.filter((u) => !ok.has(u)), searchFailed: [...plan.keys()].filter((u) => pool.failed.has(u)), reasons: Object.fromEntries(pool.failed),
      unseen: unseen.sort(order), unseenBy: unseenBy.sort(order), myPosts: myPosts.length, friends: friends.length, noList, unknown, bytes: pool.bytes };
  } finally { pool.close(); }
}
