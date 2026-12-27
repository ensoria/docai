> docai-messaging: 1.0.0 | profile: full | perspective: storefront | coverage: complete | knowledge: requires-input | source_refs: all

# Messaging Index

## Sources

| ID | Kind | Specification | API | Contract version | Location | Revision |
|---|---|---|---|---|---|---|
| source-a | pass-through | none | none | none | source.md | none |

## Operations

### channels/payload-unknown.md

| Action | Channel | Operation | Message | Task | Summary | Required context | Supplemental context |
|---|---|---|---|---|---|---|---|
| SEND | orders.a.partial-fields | partial-fields | partial-fields-message | send partial fields | Retains named payload fields and omits an unfaithful example | none | none |
| SEND | orders.b.{tenant}.partial-members | partial-members | partial-members-message | send partial members | Retains named channel parameters and message headers | none | none |
| SEND | orders.c.unknown-fields | unknown-fields | unknown-fields-message | send unknown fields | Preserves known representation identity without field names | none | none |
| SEND | orders.d.unknown-representations | unknown-representations | unknown-representations-message | send unknown representations | Preserves whole-payload state without inventing wire identity | none | none |
| SEND | orders.e.{tenant}.unknown-parameters | unknown-parameters | unknown-parameters-message | send with unknown parameters | Preserves a whole unknown channel parameter collection | none | none |

## Workflows

none

> docai-identity: set_id: b32:4hnajef3lrwaepblvktoozjfe4 | projection_id: b32:73pzrrkdwiwoscvbeu52szf3bu | set_digest: sha256:e1da0490bb5c6c023c2baaa6e76525272f1c8ad4bfcc8affdf3551393598bc03 | projection_digest: sha256:fedf98c543b22ce90aa1253ba964bb0d431c92ee5149b2c773ac6e3b20d91613
