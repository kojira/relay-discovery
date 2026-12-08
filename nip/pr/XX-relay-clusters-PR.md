<!-- PR title: NIP-XX: Relay Clusters -->

This adds **relay clusters**: small groups of relays that copy events tagged for the cluster from each other, so a client can connect to a few members and still read and write across the whole group.

## Why

A phone wants few open connections. With the outbox model, the number of connections grows with the number of follows. Communities often already have a few relays run by different operators who trust each other; if those relays copied each other's community events, a client could stay on two or three of them.

Today relays that want this run ad-hoc mirroring (strfry router, scripts) with no way to announce it, no opt-in from authors, and no shared rules (NIP-70, deletions, bans).

## Design

- **Membership is mutual and announced by the relays.** Each relay lists `["C", <name>]` (the same tag events use, so a client finds a cluster's reports with one `#C` filter) and `["peer", <name>, <url>]` in its NIP-66 operator report (signed by its NIP-11 `self` key; see the companion PR #TBD). Two relays are peers only if each lists the other. There is no coordinator key that can add members; a discovery service lists a relay only when it has ≥2 peers.
- **Authors opt in per event** with `["C", <name>]`. Untagged events are never copied. Events carry only the cluster name, never URLs.
- **Copying is pull-based.** Each member subscribes to `{"#C": [name]}` on its peers and reconciles with NIP-77. Loops are harmless because a member only passes on events new to it.
- **Each member applies its own policy** to pulled events (bans, rate limits by author, size limits), never copies NIP-70 `-` events, and honors NIP-40 and NIP-09. **Ban lists are not shared**: a false ban would spread, and operators' policies differ.

## Relation to other proposals

- **#1035 (NIP-302 relay pools)**: a pool is defined by a `30010` event from one key that lists members and pool addresses; clients connect to the pool address. Here there is no owner key and no pool address: membership exists only where operators agree pairwise, and clients connect to members directly. Copying is limited to events the author tagged.
- **NIP-65 outbox**: unchanged. Clusters reduce connections for community content; they do not replace an author's write relays.

## Implementations

- [relay-discovery](https://github.com/kojira/relay-discovery): `cluster-agent` builds `strfry router` config (one `down` stream per cluster with `{"#C": [name]}`) and runs `strfry sync` for reconciliation; `cluster-filter` is the router/write-policy plugin that applies the rules above. Tested end-to-end with four strfry relays (membership changes without restarts, NIP-70, deletions, expiration, tampered events, size/tag limits). <!-- TODO: production cluster between r.kojira.io and x.kojira.io before marking ready -->
