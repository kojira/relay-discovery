<!-- PR title: NIP-66: operator reports (relay load, limits, accepted uses, accepted countries) -->

This adds **operator reports** to NIP-66: `30166` events that a relay publishes about itself, signed by its NIP-11 `self` key. They carry what only the operator knows: how loaded the relay is right now, the rate limits it enforces, what kinds of traffic the operator is willing to carry, and from which countries it accepts connections.

It also describes how a client can pick a few relays for a shared context (a call, a room, a document) so that everyone in the context picks the same relays and different contexts spread over different relays, without a central service.

## Why

Apps that need a small set of relays for a shared context (WebRTC signaling, games, collaborative documents) currently hardcode a handful of big public relays. That concentrates traffic on those relays, and when one of them rate-limits or bans the app, every user breaks at once. Operators have no way to say "I have room for this kind of traffic" or "please don't send me this", and clients have no way to ask.

Monitors cannot answer these questions from outside: load and limits are only known to the operator, and "accepts signaling" is a policy, not something a probe can measure.

## Why NIP-66 and not a new kind

NIP-66 `30166` is already "a description of a relay, keyed by its URL". An operator report is the same event, signed by a particular key. Reusing the kind means existing monitors, indexers and clients that already read `30166` see these events with no changes, and the existing `N`, `R`, `k`, `t` tags keep their meaning.

The report is recognized only by its signer: it must be signed by the key in the relay's NIP-11 `self` field, and its `d` tag must be the relay's own URL. Anything else is a normal monitor event. `self` (not `pubkey`) is used because it is the relay's own key, so the operator's personal key never has to be on the server, and rotating `self` revokes a leaked key.

## New tags

| Tag | Meaning |
| --- | --- |
| `load` | 0–100, the operator's estimate of how close the relay is to its limits, over ≥5 min. ≥80 means "no new traffic, please". |
| `limit` | `["limit", <pubkey\|source\|ephemeral>, <events>, <seconds>]`, a rate limit the relay enforces. |
| `U` | A use the operator accepts (`social`, `dm`, `signaling`, `bulk`), or refuses with a `!` prefix. Single letter so clients can filter `#U`. |
| `accept-country` | ISO 3166-1 alpha-2 country the relay accepts connections from. |

## Relation to other proposals

- **#2257 / #2241 (`attributes` / `W`)**: `W` describes what a relay *is* (free-form PascalCase, set in NIP-11 and copied by monitors). `U` is a short fixed list of traffic classes with an explicit refusal form, used by clients to decide where to *send* a given kind of traffic. They can coexist; a relay might have `W` `Public` and `U` `!bulk`. If maintainers prefer, `U` values could be expressed as reserved `W` values instead, but the `!` refusal form and the fixed vocabulary are what make client-side selection possible.
- **#2314 (self-declaration manifest, kind 10100)**: same motivation (operators state intent, monitors verify), but a new kind keyed by the operator's `pubkey`. This PR reuses `30166` and binds the report to NIP-11 `self`, so no new kind and no TOFU step.
- **`g` vs `accept-country`**: `g` says where the relay *is*; `accept-country` says whom it *serves*. A relay in Tokyo may serve everyone; a relay in Frankfurt may serve only Japan.

## Implementations

- Relay side: [relay-discovery](https://github.com/kojira/relay-discovery) `reporter` reads load from strfry's `/metrics` (or nostrfy's stats file) and publishes operator reports. Running since 2026-12-07 on three production relays: `wss://r.kojira.io` (strfry), `wss://x.kojira.io` (strfry), `wss://n.kojira.io` (nostrfy). Their reports can be read from those relays, from `wss://yabu.me` and from `wss://nos.lol`.
- Client side: the same repository has a client library (`verifyOperatorReport`, `chooseRelays`). <!-- TODO: a second, independent client before marking ready -->

strfry already supports `relay.info.self`, so enabling this on a strfry relay is one config line plus the reporter.
