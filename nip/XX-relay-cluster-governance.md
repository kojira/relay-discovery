<!-- Draft addition to nip/XX-relay-clusters.md: cluster policy and membership votes.
     Status: design draft (2026-12-08). Not implemented yet. -->

## Cluster policy

A cluster is defined by a **policy**: a `kind:31166` addressable event, written by the cluster's founder, that sets who may join and how members decide.

```jsonc
{
  "kind": 31166,
  "pubkey": "<founder's key>",
  "content": "<purpose of the cluster, free text>",
  "tags": [
    ["d", "jp-cluster"],
    ["version", "1"],

    // size
    ["max-relays", "10"],

    // requirements a candidate must meet before it can be proposed
    ["min-age", "604800"],                    // operator reports published for at least 7 days
    ["min-uptime", "95", "259200"],           // >= 95% over the last 72 hours, measured by members
    ["accept-country", "JP"],                 // must accept connections from JP
    ["l", "ja", "ISO-639-1"],                 // must serve this language
    ["require-use", "social"],
    ["require-use", "dm"],
    ["require-nip", "9"], ["require-nip", "40"], ["require-nip", "70"], ["require-nip", "77"],
    ["min-pubkey-limit", "30", "60"],         // author limit at least 30 events per 60 s
    ["min-retention", "2592000"],             // keeps cluster events at least 30 days
    ["max-load", "80"],

    // conditions that remove a member without a vote
    ["drop-uptime", "90", "259200"],
    ["drop-silence", "21600"],                // no operator report for 6 hours

    // decisions
    ["vote-period", "259200"],                // 3 days
    ["quorum", "majority"]                    // more than half of the operators
  ]
}
```

The policy is identified by its address `31166:<founder>:<d>` and its `version`. A new version is a new event with a higher `version`; the address stays the same.

### Joining a policy

A relay takes part in a cluster by naming the policy in its operator report:

```jsonc
["C", "jp-cluster", "31166:<founder>:jp-cluster", "<version>"]
```

A relay that names a version agrees to that version. When the founder publishes a new version, each operator decides whether to move to it; relays on different versions do not count as members of each other's cluster.

### Operators and votes

- An **operator** is the `pubkey` in a relay's NIP-11 document. One operator has one vote however many member relays they run.
- **Members** are the relays that the policy has admitted (see below) and that still meet the requirements.
- **Voters** for a decision are the operators of the members at the moment the proposal was published.

### Proposals

Admission and removal are decided by vote, using [NIP-88](88.md) polls.

A member's operator proposes with a `kind:1068` poll:

```jsonc
{
  "kind": 1068,
  "content": "Admit wss://relay.example.com/ to jp-cluster",
  "tags": [
    ["a", "31166:<founder>:jp-cluster"],
    ["version", "1"],
    ["action", "admit", "wss://relay.example.com/"],   // or "remove"
    ["option", "yes", "Yes"],
    ["option", "no", "No"],
    ["polltype", "singlechoice"],
    ["endsAt", "<created_at + vote-period>"],
    ["relay", "<member relay>"], ...
  ]
}
```

- Only an operator of a member may propose, and an `admit` proposal is valid only while the cluster is below `max-relays`. Clients SHOULD show voters how the candidate meets each requirement and SHOULD NOT offer to propose a candidate that fails one; the decision itself depends only on the votes, so every member replays it the same way at any later time.
- Operators answer with `kind:1018` responses. The latest response per operator before `endsAt` counts.
- The proposal **passes** when more than half of the voters answered `yes` by `endsAt`. Not voting counts as not agreeing.
- A passed `admit` makes the candidate a member. A passed `remove` removes it; it cannot be proposed again for `vote-period`.

The first members are listed in the policy's first version with `["member", "<relay url>"]` tags. After that, members change only by vote.

### What each relay does

Every member runs the same rules on the same public events, so all members reach the same member list without talking to each other:

1. Read the policy, the proposals with its `a` tag, and their responses.
2. Replay the decisions in order of `endsAt` to get the member list.
3. Drop members that hit a `drop-*` condition (no vote needed); they return when they meet the requirements again and are re-admitted by vote.
4. Peer with the other members: list them in `peer` tags and pull from them.

A relay never changes another relay's settings; it only decides whom it pulls from.

### Uptime

Members measure each other and candidates: each member publishes NIP-66 monitor events (`kind:30166` signed by its `self` key, with `rtt-open`) about the others at a regular interval. A relay's uptime over a window is the share of checks that succeeded, taken as the median over the members that measured it.
