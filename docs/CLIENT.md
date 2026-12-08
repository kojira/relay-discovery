# Building a client (iOS or other)

Specs (normative): `nip/66-operator-reports.md` (operator reports, relay selection) and `nip/XX-relay-clusters.md` (clusters). The JavaScript in `src/` is the reference implementation; its tests in `test/` can be ported as test vectors.

What a cluster-aware client does:

1. **Find members**: `REQ {"kinds":[30166], "#C":["jp-cluster"]}` on a relay it already knows (e.g. `wss://r.kojira.io`).
2. **Verify each report** (`verifyOperatorReport`): valid signature; `d` = relay URL; fetch NIP-11 over HTTPS (`Accept: application/nostr+json`) and require `self` == event pubkey. Cache NIP-11 per relay.
3. **Drop stale reports**: older than 2 × `frequency` (from the relay's kind 10166, default 300 s).
4. **Membership** (`clusterMembers`): mutual `peer` tags only; remove relays with < 2 peers, repeatedly; keep the part connected to the trusted relay.
5. **Pick 2–3 relays** (`chooseRelays`): skip `load` ≥ 80, refused `U` uses, and `accept-country` lists without the user's country; order by `sha256(contextId || url)` ascending.
6. **Post** with `["C", "jp-cluster"]`; add the same tag to deletions (kind 5). Never with `["-"]` if the post should spread.
7. Back off from a relay that answers `rate-limited:` or `blocked:`.
8. Without any reports, fall back to the user's NIP-65 relays. Reports are never required.

Live data to test against: r.kojira.io, x.kojira.io and n.kojira.io publish reports every 5 minutes (readable from those relays, yabu.me and nos.lol). Cluster tags appear once the r+x cluster is enabled.
