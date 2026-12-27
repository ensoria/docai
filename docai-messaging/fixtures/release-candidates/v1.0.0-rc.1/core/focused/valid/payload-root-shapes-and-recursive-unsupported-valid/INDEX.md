> docai-messaging: 1.0.0 | profile: full | perspective: storefront | coverage: requires-source | knowledge: complete | source_refs: all

# Messaging Index

## Sources

| ID | Kind | Specification | API | Contract version | Location | Revision |
|---|---|---|---|---|---|---|
| source-a | pass-through | none | none | none | source.md | none |

## Operations

### channels/root-shapes.md

| Action | Channel | Operation | Message | Task | Summary | Required context | Supplemental context |
|---|---|---|---|---|---|---|---|
| SEND | roots.a.recursive | recursive-payload | recursive-payload-message | send recursive payload | Preserves a recursive schema without finite truncation | none | none |
| SEND | roots.b.array | root-array | root-array-message | send root array | Constructs a root array and its item records | none | none |
| SEND | roots.c.map | root-map | root-map-message | send root map | Constructs a dynamic-key root map | none | none |
| SEND | roots.d.object | root-object | root-object-message | send root object | Constructs a constrained open root object | none | none |
| SEND | roots.e.scalar | root-scalar | root-scalar-message | send root scalar | Constructs a scalar root value | none | none |

## Workflows

none

> docai-identity: set_id: b32:4hnajef3lrwaepblvktoozjfe4 | projection_id: b32:73pzrrkdwiwoscvbeu52szf3bu | set_digest: sha256:e1da0490bb5c6c023c2baaa6e76525272f1c8ad4bfcc8affdf3551393598bc03 | projection_digest: sha256:fedf98c543b22ce90aa1253ba964bb0d431c92ee5149b2c773ac6e3b20d91613
