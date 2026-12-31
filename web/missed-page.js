import { measure, toPubkey, npub } from './missed.js';
const $ = (id) => document.getElementById(id), host = (u) => u.replace('wss://', '');
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter((k) => k !== null && k !== '')); return e; };
const link = (href, cls, ...kids) => { const a = el('a', cls, ...kids); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };
const label = (x) => x.display || x.name || npub(x.pubkey).slice(0, 14) + '…';
const ERR = {
  nsec: '秘密鍵（nsec）は入力しないでください。使うのは公開鍵（npub）だけです。', 'bad-id': 'npub、または name@example.com の形で入力してください。', nip05: 'この名前から公開鍵を調べられませんでした。npubで試してください。',
  'no-follows': 'フォローの一覧が見つかりませんでした。', 'no-relays': '読み込み先リレーの一覧（NIP-65）が見つかりませんでした。下の「読み込み先リレーを自分で指定する」に、アプリで使っているリレーを入れてください。',
  'search-failed': '投稿を探すためのリレーに、どれもつながりませんでした。少し待ってから試してください。', 'read-failed': '読み込み先リレーのどれからも答えがなく、判定できませんでした。', stopped: '中止しました。',
};

function icon(x, big) {
  const box = el('span', big ? 'icon big' : 'icon', [...label(x)][0] ?? '?'); box.setAttribute('aria-hidden', 'true');
  if (x.picture) { const i = new Image(); i.alt = ''; i.loading = 'lazy'; i.decoding = 'async'; i.referrerPolicy = 'no-referrer'; i.onerror = () => i.remove(); i.src = x.picture; box.append(i); }
  return box;
}
function person(x, lines) {
  const pct = Math.round(100 * x.missing / x.total), bar = el('div', 'bar', el('i')); bar.firstChild.style.width = pct + '%';
  return el('li', '', icon(x), el('div', 'body',
    el('div', 'top', link('https://njump.me/' + npub(x.pubkey), 'name', label(x)), el('span', 'count', `${x.missing} / ${x.total}件`)),
    el('div', 'sub', x.name && x.name !== label(x) ? '@' + x.name + '　' : '', x.mutual ? el('b', 'mutual', '相互フォロー') : ''), bar, ...lines));
}
const relays = (list) => list.map((f) => `${host(f.url)} ${f.n}件`).join('、');
function group(title, items, render, open) {
  if (!items.length) return null;
  const d = el('details', '', el('summary', '', `${title}（${items.length}人）`)), ul = el('ul'); d.open = open; d.append(ul);
  let n = 0; const more = el('button', 'more'); more.type = 'button';
  const add = () => { ul.append(...items.slice(n, n + 50).map(render)); n += 50; more.hidden = n >= items.length; more.textContent = `残り${items.length - n}人を表示`; };
  more.onclick = add; add(); d.append(more); return d;
}
function section(title, note, list, render, none) {
  const half = list.filter((x) => x.missing / x.total >= 0.5), some = list.filter((x) => x.missing && x.missing / x.total < 0.5);
  return el('section', '', el('h2', '', title), el('p', 'note', note), half.length + some.length ? null : el('p', 'good', none), group('半分以上が見当たらない', half, render, true), group('一部が見当たらない', some, render, !half.length));
}
function show(r) {
  const half = (l) => l.filter((x) => x.missing / x.total >= 0.5).length, out = $('result');
  const stat = (n, t) => el('div', 'stat', el('b', '', n + '人'), el('span', '', t));
  out.replaceChildren(el('div', 'me', icon(r.me, true), el('div', '', el('b', '', label(r.me)), el('div', 'sub', `直近${r.days}日間の計測`))),
    el('div', 'stats', stat(half(r.unseen), '自分から見えていないかもしれない相手'), stat(half(r.unseenBy), '自分の投稿が見えていないかもしれない相手')));
  if (r.readFailed.length) out.append(el('p', 'warn', `読み込み先のうち、確かめられなかったリレーがあります: ${r.readFailed.map(host).join('、')}。相手の投稿がここにあれば、実際には見えています。`));
  const add = new Map(); for (const x of r.unseen) if (x.missing / x.total >= 0.5) for (const f of x.found) if (f.n >= x.missing / 2) add.set(f.url, (add.get(f.url) ?? 0) + 1);
  out.append(section('相手の投稿が、自分に見えていないかもしれない', `フォロー中の${r.checkedFollows}人のうち、投稿が見つかった${r.unseen.length}人について、1人につき新しい順に最大10件を調べました。`, r.unseen, (x) => person(x, [
    x.found.length ? el('div', 'line', '見つかった場所: ' + relays(x.found.slice(0, 4))) : null,
    x.shared.length && x.missing ? el('div', 'line', '相手の書き込み先と自分の読み込み先の両方にあるリレーでは: ' + x.shared.map((s) => `${host(s.url)} に${x.total}件中${s.n}件`).join('、')) : null,
  ].filter(Boolean)), '見当たらない投稿はありませんでした。'));
  if (add.size) out.lastChild.append(el('div', 'tip', el('b', '', '見えていない投稿が多くあったリレー'), el('ul', '', ...[...add].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([u, n]) => el('li', '', `${host(u)}: ${n}人分`))), 'アプリの読み込み先に足すと、その人たちの投稿が見えるようになる可能性があります。'));
  out.append(section('自分の投稿が、相手に見えていないかもしれない', r.myPosts ? `相互フォローの${r.friends}人のうち、判定できた${r.unseenBy.length}人について、自分の新しい投稿${r.myPosts}件が相手の読み込み先にあるかを調べました。リレー一覧を公開していない${r.noList}人と、読み込み先を確かめきれなかった${r.unknown}人は除いています。` : 'この期間に自分の投稿が見つからなかったため、判定していません。', r.unseenBy, (x) => person(x, [el('div', 'line', '相手の読み込み先: ' + x.read.slice(0, 8).map(host).join('、') + (x.read.length > 8 ? ` ほか${x.read.length - 8}件` : ''))]), r.unseenBy.length ? '見当たらない相手はいませんでした。' : '判定できる相手はいませんでした。'));
  out.append(el('details', 'info', el('summary', '', '今回使ったリレーと通信量'), el('p', '', '自分の読み込み先: ' + r.read.map(host).join('、')), r.searchFailed.length ? el('p', '', '投稿を探すときにつながらなかったリレー: ' + r.searchFailed.map(host).join('、')) : null, r.followCount > r.checkedFollows ? el('p', '', `フォローが${r.followCount}人いるため、一覧の後ろから${r.checkedFollows}人を調べました。`) : null, el('p', '', `受信したデータ: 約${(r.bytes / 1e6).toFixed(1)}MB（アイコンを除く）`)));
  out.hidden = false; out.scrollIntoView({ block: 'start' });
}
let stop = null;
$('form').onsubmit = async (ev) => {
  ev.preventDefault(); if (stop) { stop.abort(); return; }
  stop = new AbortController(); $('error').textContent = ''; $('result').hidden = true; $('go').textContent = '中止する'; $('progress').hidden = false;
  const step = (t, p) => { if ($('step').textContent !== t) $('step').textContent = t; $('meter').value = p; };
  try {
    const box = $('id').value; if (/nsec1/i.test(box)) { $('id').value = ''; throw new Error('nsec'); }
    step('公開鍵を確認しています', 0); const me = await toPubkey(box);
    const typed = $('relays').value.split(/[\s,]+/).filter(Boolean).map((u) => (/^\w+:\/\//.test(u) ? u : 'wss://' + u).replace(/\/+$/, '')), bad = typed.find((u) => !/^wss:\/\/[^/]+\.[^/]+/.test(u));
    if (bad) throw new Error('読み込み先リレーは wss:// で始まるアドレスで入力してください: ' + bad);
    const r = await measure({ me, days: Number($('days').value), readRelays: [...new Set(typed)], step, signal: stop.signal });
    history.replaceState(null, '', '#' + npub(me)); show(r);
  } catch (e) { $('error').textContent = ERR[stop.signal.aborted ? 'stopped' : e.message] ?? (/^読み込み先/.test(e.message) ? e.message : '計測できませんでした: ' + e.message); if (e.message === 'no-relays') $('own').open = true; }
  finally { stop = null; $('go').textContent = '計測する'; $('progress').hidden = true; }
};
$('ext').onclick = async () => { $('error').textContent = ''; try { $('id').value = npub(await window.nostr.getPublicKey()); } catch { $('error').textContent = '拡張機能から公開鍵を受け取れませんでした。'; } };
const ext = () => { $('ext').hidden = !window.nostr; }; ext(); addEventListener('load', () => setTimeout(ext, 500));
if (/^#npub1[0-9a-z]+$/.test(location.hash)) $('id').value = location.hash.slice(1);
