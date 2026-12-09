# relay-discovery

Relays say how much load they can take and what they are willing to carry, so
that apps can spread their traffic instead of hard-coding a few relays. Relays
that serve the same community can also form a cluster and copy each other's
events, so that a phone can stay on three of them.

- `nip/66-operator-reports.md`: proposed addition to NIP-66 (operator reports: `load`, `limit`, `U`, `accept-country`, and how clients choose relays)
- `nip/XX-relay-clusters.md`: proposed NIP for relay clusters (mutual `peer` tags, `C` tag, pull-based copying)
- `docs/`: design notes and an illustrated overview (Japanese)

## Programs

| Program | What it does |
| --- | --- |
| `bin/reporter.js` | Publishes this relay's operator report (kind 30166) and announcement (kind 10166) every `frequency` seconds, signed by the relay's NIP-11 `self` key. Load comes from strfry `/metrics` or nostrfy stats. |
| `bin/cluster-agent.js` | Reads verified reports, finds mutual peers, writes a strfry router config that pulls `#C`-tagged events from them, and runs `strfry sync` to fill gaps. |
| `bin/word-filter.js` | Write-policy plugin (strfry `relay.writePolicy.plugin`, or nostrfy `relay.write_policy_plugin` on a build with plugin support) that drops events whose content or `r` tags contain a muted word, URL or `/regex/`. The list file is re-read on change. `--next "<cmd>"` chains another plugin. |
| `bin/cluster-filter.js` | strfry plugin for the pulled events: checks the cluster tag, the ban list and a per-author limit, drops protected (`-`) and expired events. |

The library (`src/index.js`) has the same pieces for clients: building and
verifying reports, and `chooseRelays()` for picking relays per context.

## Check reports in a browser

https://kojira.github.io/relay-discovery/check/ reads operator reports from relays and verifies them against NIP-11 `self`, in the browser. Parameters: `?relays=wss://a,wss://b&targets=wss://c` (targets may be `#<cluster>`). Rebuild its bundle with `npm run build:check`.

## Quick start

```sh
git clone https://github.com/kojira/relay-discovery && cd relay-discovery && npm ci --omit=dev
node bin/setup.js
```

`rd-setup` asks a few questions (relay URL, strfry or nostrfy, countries, uses to refuse, cluster), creates the relay key, the config and systemd / launchd service files, and prints the one line to add to NIP-11. It does not edit the relay's files or start anything.

## Running on a strfry relay

1. Give the relay its own key, and put the public key in `relay.info.self` in `strfry.conf`. Clients ignore reports whose signer is not the NIP-11 `self`.
2. Copy `config.example.json`, fill in the relay URL and limits.
3. `node bin/reporter.js config.json`
4. For clusters: `strfry router /etc/strfry/router-cluster.conf` and `node bin/cluster-agent.js config.json`. The router re-reads its config when the agent rewrites it; nothing needs a restart when peers change.

`--dry-run` (reporter) prints the events instead of publishing them. `--once` runs one round.

## Tests

```sh
npm test                                   # unit tests
STRFRY=/path/to/strfry test/e2e/run.sh     # four local strfry relays, 24 checks
```

Status: draft. Not deployed yet.
