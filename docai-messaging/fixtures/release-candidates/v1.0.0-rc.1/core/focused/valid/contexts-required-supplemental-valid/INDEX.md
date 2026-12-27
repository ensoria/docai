> docai-messaging: 1.0.0 | profile: full | perspective: storefront | coverage: complete | knowledge: complete | source_refs: all

# Messaging Index

## Sources

| ID | Kind | Specification | API | Contract version | Location | Revision |
|---|---|---|---|---|---|---|
| source-a | pass-through | none | none | none | source.md | none |

## Operations

### channels/orders.md

| Action | Channel | Operation | Message | Task | Summary | Required context | Supplemental context |
|---|---|---|---|---|---|---|---|
| SEND | orders.commands | create-order | create-order | create order | Creates an order command | workflows/a-required.md, workflows/none.md | references/guide.md, workflows/z-supplemental.md |

## Workflows

| Name | Summary | Details |
|---|---|---|
| A required | Required order sequence | workflows/a-required.md |
| None named | Unambiguous none path | workflows/none.md |
| Z supplemental | Optional order sequence | workflows/z-supplemental.md |

> docai-identity: set_id: b32:4hnajef3lrwaepblvktoozjfe4 | projection_id: b32:73pzrrkdwiwoscvbeu52szf3bu | set_digest: sha256:e1da0490bb5c6c023c2baaa6e76525272f1c8ad4bfcc8affdf3551393598bc03 | projection_digest: sha256:fedf98c543b22ce90aa1253ba964bb0d431c92ee5149b2c773ac6e3b20d91613

