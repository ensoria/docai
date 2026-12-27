> docai-messaging: 1.0.0 | profile: full | perspective: storefront | coverage: complete | knowledge: requires-input | source_refs: all

# Messaging Index

## Sources

| ID | Kind | Specification | API | Contract version | Location | Revision |
|---|---|---|---|---|---|---|
| source-a | pass-through | none | none | none | source.md | none |

## Operations

### channels/behavior.md

| Action | Channel | Operation | Message | Task | Summary | Required context | Supplemental context |
|---|---|---|---|---|---|---|---|
| SEND | behavior.commands | at-least-once | at-least-once | send at least once | Retries ambiguous publishes with a stable deduplication key | none | none |
| SEND | behavior.commands | at-most-once | at-most-once | send at most once | Attempts the publish once without retrying an ambiguous outcome | none | none |
| SEND | behavior.commands | exactly-once | exactly-once | send exactly once | Commits the publish within one qualified transaction boundary | none | none |
| SEND | behavior.commands | unknown-facts | unknown-facts | send with unknown behavior | Requires authoritative handler and broker behavior inputs | none | none |

## Workflows

none

> docai-identity: set_id: b32:4hnajef3lrwaepblvktoozjfe4 | projection_id: b32:73pzrrkdwiwoscvbeu52szf3bu | set_digest: sha256:e1da0490bb5c6c023c2baaa6e76525272f1c8ad4bfcc8affdf3551393598bc03 | projection_digest: sha256:fedf98c543b22ce90aa1253ba964bb0d431c92ee5149b2c773ac6e3b20d91613
