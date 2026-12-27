> docai-messaging: 1.0.0 | profile: full | perspective: storefront | coverage: requires-source | knowledge: requires-input | source_refs: all

# Messaging Index

## Sources

| ID | Kind | Specification | API | Contract version | Location | Revision |
|---|---|---|---|---|---|---|
| source-a | pass-through | none | none | none | source.md | none |

## Operations

### channels/replies.md

| Action | Channel | Operation | Message | Task | Summary | Required context | Supplemental context |
|---|---|---|---|---|---|---|---|
| RECEIVE | replies.static.{tenant} | consume-static-reply | static-reply | consume reply | Independently consumes the same channel message used by an embedded reply | none | none |
| SEND | requests.channel-unknown | channel-unknown-reply | channel-unknown-request-message | send channel-unknown request | Retains the primary operation while the reply channel needs authoritative input | none | none |
| SEND | requests.dynamic | dynamic-request | dynamic-request-message; reply:dynamic-reply | send dynamic request | Receives a correlated response on a request-selected dynamic channel | none | none |
| SEND | requests.none | no-reply | no-reply-message | send one-way request | Sends a request with an authoritatively absent reply contract | none | none |
| RECEIVE | requests.receive | receive-request | receive-request-message; reply:receive-reply | receive request | Sends a correlated response whose deadline follows conventions | none | none |
| SEND | requests.static | static-request | static-request-message; reply:static-reply | send static request | Receives a correlated response on a parameterized static channel | none | none |
| SEND | requests.unknown | unknown-reply | unknown-reply-message | send unknown reply request | Retains the primary operation while reply selection needs input | none | none |
| SEND | requests.unsupported | unsupported-reply | unsupported-reply-message | send unsupported reply request | Retains the primary operation while zero-message reply selection is unprojectable | none | none |

## Workflows

none

> docai-identity: set_id: b32:4hnajef3lrwaepblvktoozjfe4 | projection_id: b32:73pzrrkdwiwoscvbeu52szf3bu | set_digest: sha256:e1da0490bb5c6c023c2baaa6e76525272f1c8ad4bfcc8affdf3551393598bc03 | projection_digest: sha256:fedf98c543b22ce90aa1253ba964bb0d431c92ee5149b2c773ac6e3b20d91613
