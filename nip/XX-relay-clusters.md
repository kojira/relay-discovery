NIP-XX
======

Relay Clusters
--------------

`draft` `optional` `relay`

A relay cluster is a group of relays that copy events to each other, so that a client can connect to a few of them and still read and write across the whole group.

Membership is decided by the relays themselves. Each relay names the peers it copies from, and two relays are peers only if each names the other. There is no coordinator key.

## Motivation

A phone wants to keep few connections open. With the outbox model, it has to follow every author to their own relays, and the number of connections grows with the follows. If relays that serve the same community copy each other's events, a client can stay on three of them.

## Declaring peers

A relay declares its clusters in its [NIP-66](66.md) operator report (a `30166` event signed by its NIP-11 `self` key):

```jsonc
["C", "<name>"],
["peer", "<name>", "<peer relay url>"]
```

- `C` names a cluster the relay belongs to. It is the same tag that events use (see below), so a client can find the reports of a cluster with one filter: `{"kinds": [30166], "#C": ["<name>"]}`. A name is a lowercase string of `a-z`, `0-9` and `-`, such as `jp-social`.
- `peer` names a relay this relay copies from, for that cluster. One tag per peer.

Two relays are **peers** in cluster `X` when both reports have `["C", X]`, and each lists the other in a `peer` tag for `X`. A one-sided `peer` tag has no effect.

A relay leaves a cluster, or drops a peer, by removing the tags from its next report.

A `C` tag alone does not make a relay a member; only mutual `peer` tags do. Anyone can publish a report with `["C", "jp-social"]`, and it has no effect unless members name that relay back.

Relays with the same cluster name that are not connected through peers are separate clusters. A client that asks for a cluster by name SHOULD also give one relay it trusts to be in it, and use the relays connected to that one.

The members of a cluster, as seen from a relay that a client trusts to be in it, are the relays reachable from that relay through mutual peer links. Two relays are enough. A relay joins only when an existing member names it back, so the current members decide who joins, and relays that name each other but no member are not part of the cluster.

## Finding members

A client that wants to use cluster `X`:

1. Asks one or more relays for `{"kinds": [30166], "#C": ["X"]}`.
2. Keeps only operator reports ([NIP-66](66.md)): the signer is the `self` key in the NIP-11 document of the `d` relay. Reports older than twice their relay's `frequency` are dropped.
3. Builds the graph of mutual peers and takes the part connected to a relay it already trusts to be in `X`.
4. Picks two or three members to connect to, using the selection rules of NIP-66 (for example, skipping relays whose `load` is `80` or more).

Since every member stores every event tagged for the cluster, reading from any member gives the whole cluster.

## Tagging events

An author asks for an event to be spread in a cluster with a `C` tag:

```jsonc
["C", "jp-social"]
```

Because `C` is a single letter, relays index it, and peers can subscribe to `{"#C": ["jp-social"]}`.

An event carries only the cluster name, never relay URLs. The author cannot choose where the event goes beyond the members that the operators agreed on.

Clients SHOULD add the same `C` tag to deletion requests ([NIP-09](09.md)) for tagged events, and MAY add it to their `kind 0` and `kind 10002` so that profiles and relay lists reach every member.

## Copying

Each member **pulls** from its peers. It subscribes to new events with the cluster's `C` tag, and periodically reconciles with each peer ([NIP-77](77.md)) using the same filter, to fill gaps.

- A member MUST run every pulled event through the same checks as events written by clients (bans, per-author rate limits, size limits), including events that arrive through reconciliation. It counts rate limits by the event's author, since the connecting address is the peer.
- A member MUST NOT copy events that have a `-` tag ([NIP-70](70.md)).
- A member MUST honor `expiration` ([NIP-40](40.md)) and deletion requests the same way as for its own events.
- A member MUST ignore events without the cluster's `C` tag, even if a peer sends them.

Pulling makes loops harmless: a member only passes on events that are new to it, and an event it already has is not stored again, so it is not passed on again. An event therefore reaches members that are not direct peers of its first relay one hop at a time.

Ban lists are not shared. Each operator decides what to accept.

## Implementation

[relay-discovery](https://github.com/kojira/relay-discovery) implements this for strfry with the existing `strfry router` (one `down` stream per cluster with filter `{"#C": [<name>]}`), a router plugin that applies the checks above, and `strfry sync` for reconciliation. Peers can be added and removed without restarting the relay or the router.

## Notes

- Each member stores every tagged event of the cluster, so clusters SHOULD stay small (a few to a dozen relays) and limited to one community or use.
- [NIP-17](17.md) direct messages go to the recipient's inbox relays and are not affected.
