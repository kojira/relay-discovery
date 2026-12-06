# relay-discovery

Relay discovery with operator consent and live load, so apps can spread their traffic across relays instead of hard-coding a few.

- **reporter**: runs next to a relay and publishes the operator's own NIP-66 (kind 30166) event with load, limits and accepted uses.
- **seed**: collects those events, measures relays itself, scores them and answers "which relays may I use for X, for room Y".

Status: design (see `docs/DESIGN.md`, Japanese). Nothing to run yet.
