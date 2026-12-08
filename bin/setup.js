#!/usr/bin/env node
// rd-setup: interactive setup for a relay operator.
//
//   rd-setup [--dir <dir>] [--yes] [--relay-url wss://...] [--software strfry|nostrfy]
//            [--metrics-url URL] [--stats-file PATH] [--country JP,...]
//            [--refuse signaling,bulk] [--cluster jp-cluster --peers wss://a,wss://b]
//
// It creates, in <dir> (default ~/.relay-discovery):
//   self.key       the relay's own secret key (0600), unless it already exists
//   config.json    reporter / cluster settings
//   service files  a systemd user unit and a launchd plist, ready to install
// and prints the one line to add to the relay's NIP-11 config.
// It never edits the relay's own files and never starts or restarts anything.

import { createInterface } from 'node:readline/promises';
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';
import { npubEncode } from 'nostr-tools/nip19';
import { normalizeRelayUrl } from '../src/report.js';

const RD = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const USES = ['social', 'dm', 'signaling', 'bulk'];
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const yes = args.includes('--yes');
const list = (s) => (s ?? '').split(',').map((x) => x.trim()).filter(Boolean);

// one line iterator, so answers piped on stdin are not lost between questions
const rl = yes ? null : createInterface({ input: process.stdin, terminal: false });
const lines = rl ? rl[Symbol.asyncIterator]() : null;
async function ask(q, def) {
  if (yes) return def ?? '';
  process.stdout.write(def !== undefined && def !== '' ? `${q} [${def}]: ` : `${q}: `);
  const { value, done } = await lines.next();
  if (!process.stdin.isTTY) process.stdout.write('\n');
  const a = done ? '' : String(value).trim();
  return a || def || '';
}

const dir = resolve(opt('dir') ?? join(homedir(), '.relay-discovery'));
mkdirSync(dir, { recursive: true, mode: 0o700 });

console.log('relay-discovery setup\n');
const relayUrl = normalizeRelayUrl(await ask('Relay URL (wss://...)', opt('relay-url')));
if (!/^wss?:\/\//.test(relayUrl)) { console.error('a wss:// URL is required'); process.exit(2); }
const software = (await ask('Relay software (strfry / nostrfy)', opt('software') ?? 'strfry')).toLowerCase();
let source;
if (software === 'nostrfy') {
  const f = await ask('Path to nostrfy.stats.json (empty: read it from NIP-11)', opt('stats-file'));
  source = f ? { type: 'nostrfy', statsFile: resolve(f) } : { type: 'nostrfy', nip11Url: relayUrl.replace(/^ws/, 'http') };
} else {
  source = { type: 'strfry', metricsUrl: await ask('strfry metrics URL', opt('metrics-url') ?? 'http://127.0.0.1:7777/metrics') };
}
const maxEps = Number(await ask('Events per second the relay can take comfortably', opt('max-eps') ?? '100'));
const countries = list(await ask('Accept connections only from these countries (ISO codes, comma separated; empty = anywhere)', opt('country') ?? ''))
  .map((c) => c.toUpperCase());
const refuse = list(await ask(`Uses to refuse (${USES.join(', ')}; empty = accept all)`, opt('refuse') ?? ''))
  .filter((u) => USES.includes(u));
const cluster = await ask('Cluster to join (empty = none)', opt('cluster') ?? '');
const peers = cluster ? list(await ask('Peer relay URLs in that cluster (comma separated)', opt('peers') ?? '')).map(normalizeRelayUrl) : [];
let strfryBin, strfryConf, banlist;
if (cluster) {
  if (software !== 'strfry') { console.error('clusters need strfry for now'); process.exit(2); }
  strfryBin = resolve(await ask('Path to the strfry binary', opt('strfry-bin') ?? '/usr/local/bin/strfry'));
  strfryConf = resolve(await ask('Path to strfry.conf', opt('strfry-conf') ?? '/etc/strfry.conf'));
  banlist = await ask('Ban list file to apply to pulled events (one hex pubkey per line; empty = none)', opt('banlist') ?? '');
}

// key: keep an existing one, so re-running setup never changes the relay's identity
const keyFile = join(dir, 'self.key');
let created = false;
if (!existsSync(keyFile)) {
  writeFileSync(keyFile, bytesToHex(generateSecretKey()), { mode: 0o600 });
  created = true;
}
chmodSync(keyFile, 0o600);
const pk = getPublicKey(hexToBytes(readFileSync(keyFile, 'utf8').trim()));

const cfgFile = join(dir, 'config.json');
const cfg = {
  relayUrl,
  secretKeyFile: keyFile,
  frequency: 300,
  // only the relay itself and its cluster peers by default; add others in config.json if wanted
  publishTo: [relayUrl, ...peers],
  load: { source, caps: { maxEventsPerSec: maxEps }, sampleEverySec: 15, windowSec: 300 },
  limits: [],
  uses: { accept: USES.filter((u) => !refuse.includes(u)), refuse },
  acceptCountries: countries,
  nips: [],
  clusters: cluster ? [{ name: cluster, peers }] : [],
};
if (cluster) {
  cfg.strfry = {
    routerConfig: join(dir, 'cluster-router.conf'),
    pluginCmd: `${process.execPath} ${join(RD, 'bin/cluster-filter.js')} --config ${join(dir, 'config.json')}`,
    strfryBin, strfryConfig: strfryConf, syncEverySec: 3600,
  };
  cfg.filter = {
    ...(banlist ? { banlistFile: resolve(banlist) } : {}),
    authorLimit: { events: 300, seconds: 180 },
    totalLimit: { perSec: 1, burst: 60 },
    maxEventBytes: 262144, maxTags: 2000,
  };
  const rc = join(dir, 'cluster-router.conf');
  if (!existsSync(rc)) writeFileSync(rc, 'connectionTimeout = 20\nstreams {\n}\n');
}
if (existsSync(cfgFile)) writeFileSync(`${cfgFile}.bak-${Date.now()}`, readFileSync(cfgFile));
writeFileSync(cfgFile, JSON.stringify(cfg, null, 2) + '\n', { mode: 0o600 });

// service files: written next to the config, not installed
const node = process.execPath;
const services = [{ name: 'reporter', cmd: [node, join(RD, 'bin/reporter.js'), cfgFile], what: `reporter for ${relayUrl}` }];
if (cluster) {
  services.push({ name: 'cluster-router', cmd: [strfryBin, `--config=${strfryConf}`, 'router', join(dir, 'cluster-router.conf')], what: 'strfry router for cluster streams' });
  services.push({ name: 'cluster-agent', cmd: [node, join(RD, 'bin/cluster-agent.js'), cfgFile], what: 'cluster agent (mutual peers, router config, sync)' });
}
for (const sv of services) {
  writeFileSync(join(dir, `relay-discovery-${sv.name}.service`), `[Unit]
Description=relay-discovery ${sv.what}
After=network-online.target

[Service]
ExecStart=${sv.cmd.join(' ')}
Restart=always
RestartSec=30

[Install]
WantedBy=default.target
`);
  const label = `io.relay-discovery.${sv.name}`;
  writeFileSync(join(dir, `${label}.plist`), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>${label}</string>
<key>ProgramArguments</key><array>${sv.cmd.map((c) => `<string>${c}</string>`).join('')}</array>
<key>RunAtLoad</key><true/>
<key>KeepAlive</key><true/>
<key>ThrottleInterval</key><integer>30</integer>
<key>StandardOutPath</key><string>${join(dir, `${sv.name}.log`)}</string>
<key>StandardErrorPath</key><string>${join(dir, `${sv.name}.log`)}</string>
</dict></plist>
`);
}
const names = services.map((sv) => sv.name);

console.log(`
Done. Files are in ${dir}
  self.key     ${created ? 'new relay key (keep it private)' : 'existing key kept'}
  config.json  settings (edit freely; the reporter re-reads it)

The relay's own public key:
  ${pk}
  ${npubEncode(pk)}

Next steps (nothing has been changed on your relay yet):

1. Publish the key in NIP-11.
${software === 'nostrfy'
    ? `   nostrfy: NIP-11 "self" comes from relay.private_key. Either set it to the key in self.key,
   or put nostrfy's existing private key into self.key instead.`
    : `   strfry: add this line inside relay { info { ... } } of strfry.conf.
   strfry re-reads the file; no restart is needed.

       self = "${pk}"`}

   Also set the operator's public key (yours, hex) in NIP-11, so that the operator console and
   clusters can find your relays and count your vote:
${software === 'nostrfy'
    ? `       nostrfy.toml:  [relay] pubkey = "<your hex pubkey>"   then: kill -HUP <nostrfy pid> (no restart)`
    : `       strfry.conf:   relay { info { pubkey = "<your hex pubkey>" } }   (re-read automatically)`}

2. Check that the report looks right (prints, does not publish):
     node ${join(RD, 'bin/reporter.js')} ${cfgFile} --once --dry-run

3. Run it in the background (${names.join(', ')}):
     Linux (systemd):  cp ${dir}/relay-discovery-*.service ~/.config/systemd/user/
${names.map((n) => `                       systemctl --user enable --now relay-discovery-${n}`).join('\n')}
     macOS (launchd):  cp ${dir}/io.relay-discovery.*.plist ~/Library/LaunchAgents/
${names.map((n) => `                       launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/io.relay-discovery.${n}.plist`).join('\n')}
${cluster ? `
   Pulling starts only after each peer also names ${relayUrl} in its report.
   Your existing strfry router / stream setup is not touched; the cluster uses its own router.
` : ''}
To stop: disable the services. The "self" line can stay.
`);
rl?.close();
