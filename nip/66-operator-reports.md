<!-- Proposed addition to NIP-66 (66.md). Insert after "Relay Monitor Announcements". -->

## Operator Reports

A relay MAY publish `30166` events about itself. These are called operator reports. They tell clients how much load the relay can take right now, and what the operator is willing to carry.

An operator report is a `30166` event that is signed by the key in the `self` field of the relay's [NIP-11](11.md) document, and whose `d` tag is the relay's own URL. A client MUST fetch the NIP-11 document from that URL and check the `self` field before treating an event as an operator report. Any other `30166` event is a normal monitor event, even if it carries the tags below.

The relay SHOULD also publish a `10166` announcement with its `frequency`, and SHOULD publish both events to itself.

Operator reports may use every tag defined above, and these additional tags:

- `load` - Current utilization, as an integer from `0` to `100`. It is the operator's estimate of how close the relay is to its limits. Relays SHOULD compute it over a window of at least five minutes, so that a short spike does not move it. A value of `80` or more means that the relay does not want new traffic.
- `limit` - A rate limit enforced by the relay: `["limit", <scope>, <events>, <seconds>]`. `scope` is one of `pubkey` (per author), `source` (per connecting address) or `ephemeral` (all ephemeral events together). A client that keeps under these limits will not be rate-limited.
- `U` - A use the operator accepts, or refuses when prefixed with `!`. See below. Repeated for each use.
- `p` - The operator's pubkey, the same as the `pubkey` field of the relay's NIP-11 document. It lets a client find every relay an operator runs with one filter (`{"kinds": [30166], "#p": [<operator>]}`). Clients MUST check it against NIP-11 before treating the relay as the operator's, since the relay key alone signs the report.
- `accept-country` - An [ISO 3166-1 alpha-2](https://en.wikipedia.org/wiki/ISO_3166-1_alpha-2) code of a country from which the relay accepts connections. Repeated for each country. If absent, the relay accepts connections from anywhere.

Values SHOULD be rounded (for example `load` to multiples of 5), so that the report does not hand an attacker a precise measure of the relay's state.

### Uses

A use describes a kind of traffic. It is broader than `k`, which lists kinds: the same kind can be cheap for one app and expensive for another.

| Use         | Traffic                                                                 |
| ----------- | ----------------------------------------------------------------------- |
| `social`    | Notes, reactions, profiles and other events written by people          |
| `dm`        | Being a [NIP-17](17.md) inbox relay                                    |
| `signaling` | Short-lived events for connecting peers, such as WebRTC offers, answers and candidates. Usually ephemeral |
| `bulk`      | Large or frequent machine-written events, such as app state sync        |

A client that uses a relay for one of these uses SHOULD pick relays that list it, and MUST NOT pick relays that refuse it.

### Example

```jsonc
{
  "kind": 30166,
  "pubkey": "<the relay's NIP-11 self key>",
  "content": "",
  "tags": [
    ["d", "wss://relay.example.com/"],
    ["N", "1"], ["N", "11"], ["N", "17"], ["N", "42"],
    ["load", "25"],
    ["limit", "pubkey", "300", "180"],
    ["limit", "ephemeral", "6000", "60"],
    ["U", "social"],
    ["U", "dm"],
    ["U", "signaling"],
    ["U", "!bulk"],
    ["accept-country", "JP"]
  ]
}
```

### Choosing relays

A client that needs a few relays for a shared context, such as a call, a game room or a document, SHOULD choose them so that everyone in the context picks the same ones, and different contexts spread over different relays:

1. Take the operator reports that list the needed use, that are newer than twice their relay's `frequency`, and whose `load` is below `80`.
2. For each relay, compute `sha256(<context id> || <relay url>)`.
3. Use the `n` relays with the lowest values.

When a relay drops out, only the contexts that used it move, and only to one other relay (rendezvous hashing).

A client SHOULD stop sending to a relay for a while when the relay answers `rate-limited:` or `blocked:`.

A client can run these steps itself; no central service is needed. A service MAY run them for clients that cannot (for example, to return a list over HTTP), but every client that runs the steps on the same reports gets the same relays.

### Trust

Operator reports are claims. Clients and monitors SHOULD compare them with what they measure (for example, a relay that lists `signaling` but rejects ephemeral events). The rules in Risk Mitigation apply: a client MUST still work without any report.
