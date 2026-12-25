> docai-messaging: 1.0.0 | profile: full | perspective: storefront | coverage: requires-source | knowledge: complete | source_refs: all

# Messaging Index

## Sources

| ID | Kind | Specification | API | Contract version | Location | Revision |
|---|---|---|---|---|---|---|
| source-a | pass-through | none | none | none | source.md | none |

## Operations

### channels/messages.md

| Action | Channel | Operation | Message | Task | Summary | Required context | Supplemental context |
|---|---|---|---|---|---|---|---|
| SEND | requests.multiple | multiple-messages | alpha-request; zeta-request; reply:accepted-reply; reply:rejected-reply | send multiple messages | Selects primary and reply messages while retaining replacement routing prose | none | none |
| SEND | requests.single | single-message | single-request; reply:single-reply | send single message | Uses complete primary and reply Message replacements without selection prose | none | none |

## Workflows

none

> docai-identity: set_id: b32:4hnajef3lrwaepblvktoozjfe4 | projection_id: b32:73pzrrkdwiwoscvbeu52szf3bu | set_digest: sha256:e1da0490bb5c6c023c2baaa6e76525272f1c8ad4bfcc8affdf3551393598bc03 | projection_digest: sha256:fedf98c543b22ce90aa1253ba964bb0d431c92ee5149b2c773ac6e3b20d91613
