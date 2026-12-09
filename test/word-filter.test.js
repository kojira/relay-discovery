import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function run(list, lines, extra = []) {
  const dir = mkdtempSync(join(tmpdir(), 'wf-'));
  const f = join(dir, 'words.txt'); writeFileSync(f, list);
  return new Promise((resolve) => {
    const p = spawn(process.execPath, ['bin/word-filter.js', '--list', f, ...extra], { stdio: ['pipe', 'pipe', 'ignore'] });
    let out = ''; p.stdout.on('data', (d) => { out += d; });
    p.on('exit', () => resolve(out.trim().split('\n').map((l) => JSON.parse(l))));
    for (const l of lines) p.stdin.write(JSON.stringify(l) + '\n');
    p.stdin.end();
  });
}
const ev = (id, content, tags = []) => ({ type: 'new', event: { id, pubkey: 'p', kind: 1, tags, content }, sourceInfo: '192.0.2.1' });

test('mutes text (any case), regex, and r-tag URLs; keeps order', async () => {
  const r = await run('# list\nai.evmnest.cc\n/free\\s+eth/\n', [
    ev('1', 'hello'), ev('2', 'claim at https://AI.EVMNEST.CC/'), ev('3', 'Free   ETH'), ev('4', 'see link', [['r', 'https://ai.evmnest.cc/x']]), ev('5', 'evmnest alone is fine'),
  ]);
  assert.deepEqual(r.map((x) => [x.id, x.action]), [['1', 'accept'], ['2', 'shadowReject'], ['3', 'shadowReject'], ['4', 'shadowReject'], ['5', 'accept']]);
});

test('reject action carries a message', async () => {
  const r = await run('bad\n', [ev('1', 'bad word')], ['--action', 'reject']);
  assert.equal(r[0].action, 'reject');
  assert.match(r[0].msg, /^blocked:/);
});

test('empty list accepts everything', async () => {
  const r = await run('# nothing\n', [ev('1', 'ai.evmnest.cc')]);
  assert.equal(r[0].action, 'accept');
});
