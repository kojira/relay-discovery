#!/usr/bin/env node
// rd-word-filter: a write-policy plugin (strfry relay.writePolicy.plugin, or
// nostrfy relay.write_policy_plugin) that drops events whose content contains
// a muted word or URL.
//
//   rd-word-filter --list <words.txt> [--action shadowReject|reject] [--log <file>]
//
// words.txt: one entry per line, `#` comments allowed. Re-read when it changes.
//   plain text       case-insensitive substring of the content (e.g. ai.evmnest.cc)
//   /regex/flags     JavaScript regular expression on the content
// Entries also match the values of `r` tags (URLs) so a link cannot hide there.
//
// Chain it in front of another plugin with --next "<command>": events that pass
// are forwarded to that plugin and its answer is returned.

import { createInterface } from 'node:readline';
import { readFileSync, statSync, appendFileSync } from 'node:fs';
import { spawn } from 'node:child_process';

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const listFile = opt('list');
if (!listFile) { process.stderr.write('usage: rd-word-filter --list <words.txt> [--action shadowReject|reject] [--log <file>] [--next "<plugin command>"]\n'); process.exit(2); }
const action = opt('action') ?? 'shadowReject';
const logFile = opt('log');
const nextCmd = opt('next');

let rules = [];
let mtime = 0;
function load() {
  let m; try { m = statSync(listFile).mtimeMs; } catch { rules = []; return; }
  if (m === mtime) return;
  mtime = m;
  const next = [];
  for (const raw of readFileSync(listFile, 'utf8').split('\n')) {
    const line = raw.replace(/\s+#.*$/, '').trim();
    if (!line || line.startsWith('#')) continue;
    const re = line.match(/^\/(.+)\/([a-z]*)$/);
    try {
      next.push(re ? { label: line, re: new RegExp(re[1], re[2].includes('i') ? re[2] : re[2] + 'i') } : { label: line, text: line.toLowerCase() });
    } catch (e) { process.stderr.write(`rd-word-filter: bad entry ${line}: ${e.message}\n`); }
  }
  rules = next;
  process.stderr.write(`rd-word-filter: ${rules.length} entries from ${listFile}\n`);
}
load();
setInterval(load, 5000).unref();

export function match(ev, list = rules) {
  const hay = [String(ev?.content ?? ''), ...(Array.isArray(ev?.tags) ? ev.tags.filter((t) => t[0] === 'r').map((t) => String(t[1] ?? '')) : [])];
  for (const r of list) {
    for (const h of hay) {
      if (r.re ? r.re.test(h) : h.toLowerCase().includes(r.text)) return r.label;
    }
  }
  return null;
}

// optional next plugin in the chain
let next = null;
const waiting = [];
function startNext() {
  next = spawn('/bin/sh', ['-c', nextCmd], { stdio: ['pipe', 'pipe', 'inherit'] });
  createInterface({ input: next.stdout }).on('line', (l) => { const w = waiting.shift(); if (w) w(l); });
  next.on('exit', () => { next = null; while (waiting.length) waiting.shift()(null); });
}
function askNext(line) {
  return new Promise((resolve) => {
    if (!next) startNext();
    waiting.push(resolve);
    next.stdin.write(line + '\n');
  });
}

const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');
// answers must stay in request order even when the next plugin is slower
let chain = Promise.resolve();
const input = createInterface({ input: process.stdin, terminal: false });
// the relay closed our stdin (stop or restart): finish pending answers, stop the chain, exit
input.on('close', () => { chain.then(() => { try { next?.stdin.end(); next?.kill('SIGTERM'); } catch { /* ignore */ } process.exit(0); }); });
input.on('line', (line) => {
  let req; try { req = JSON.parse(line); } catch { return; }
  const id = req?.event?.id ?? '';
  const hit = match(req?.event);
  chain = chain.then(async () => {
    if (hit) {
      if (logFile) try { appendFileSync(logFile, `${Math.floor(Date.now() / 1000)}\t${req.sourceInfo ?? ''}\t${req.event.pubkey}\t${id}\t${hit}\n`); } catch { /* ignore */ }
      out({ id, action, msg: action === 'reject' ? 'blocked: content not allowed on this relay' : '' });
      return;
    }
    if (!nextCmd) { out({ id, action: 'accept' }); return; }
    const resp = await askNext(line);
    if (resp === null) { out({ id, action: 'accept' }); return; } // next plugin gone: do not block writes
    process.stdout.write(resp + '\n');
  });
});
