import { test } from 'node:test';
import assert from 'node:assert/strict';
import { transitionStats } from '../src/transition.js';

const ev = (pubkey, kind, tags, at = 86400 * 10) => ({ pubkey, kind, tags, created_at: at });

test('transitionStats counts addressed events by client, kind, author and day', () => {
  const evs = [
    ev('a', 1, [['C', 'jp'], ['client', 'lumilumi']]),
    ev('a', 7, [['client', 'lumilumi']]),
    ev('b', 1, [['client', 'Amethyst']]),
    ev('b', 1, [['C', 'other'], ['client', 'Amethyst']]),
    ev('c', 1, [], 86400 * 11),
    ev('c', 20001, [['C', 'jp']]), // ephemeral: not counted by default
  ];
  const s = transitionStats(evs, { cluster: 'jp' });
  assert.equal(s.total, 5);
  assert.equal(s.tagged, 1);
  assert.equal(s.share, 0.2);
  assert.deepEqual(s.authors, { total: 3, tagging: 1, share: 1 / 3 });
  assert.deepEqual(s.byClient.map((x) => [x.client, x.total, x.tagged]), [['lumilumi', 2, 1], ['Amethyst', 2, 0], ['(なし)', 1, 0]]);
  assert.deepEqual(s.byKind, [{ kind: 1, total: 4, tagged: 1 }, { kind: 7, total: 1, tagged: 0 }]);
  assert.deepEqual(s.series.map((x) => [x.at / 86400, x.total, x.tagged]), [[10, 4, 1], [11, 1, 0]]);
  assert.equal(transitionStats([], { cluster: 'jp' }).share, null);
});
