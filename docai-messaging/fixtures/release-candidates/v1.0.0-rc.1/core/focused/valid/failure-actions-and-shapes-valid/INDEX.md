> docai-messaging: 1.0.0 | profile: full | perspective: storefront | coverage: requires-source | knowledge: requires-input | source_refs: all

# Messaging Index

## Sources

| ID | Kind | Specification | API | Contract version | Location | Revision |
|---|---|---|---|---|---|---|
| source-a | pass-through | none | none | none | source.md | none |

## Operations

### channels/failures.md

| Action | Channel | Operation | Message | Task | Summary | Required context | Supplemental context |
|---|---|---|---|---|---|---|---|
| RECEIVE | failures.expanded | expanded-receive | expanded-receive-message | process failure-prone message | Processes a message with operation-specific failure recovery | none | none |
| SEND | failures.expanded-deviation | expanded-with-deviation | expanded-with-deviation-message | publish with overridden recovery | Publishes with deviations and operation-specific failure recovery | none | none |
| SEND | failures.none | none | none-message | publish without operation failures | Publishes with only common failure conventions | none | none |
| SEND | failures.none-deviation | none-with-deviation | none-with-deviation-message | publish with suppressed convention | Publishes after suppressing an inherited failure convention | none | none |
| SEND | failures.unknown | unknown | unknown-message | publish with unknown failures | Publishes while operation-specific failure behavior is unknown | none | none |
| SEND | failures.unknown-deviation | unknown-with-deviation | unknown-with-deviation-message | publish with deviation and unknown failures | Publishes with a known deviation and unknown failure behavior | none | none |
| SEND | failures.unsupported | unsupported | unsupported-message | publish with unsupported failures | Publishes with externally documented failure handling | none | none |
| SEND | failures.unsupported-deviation | unsupported-with-deviation | unsupported-with-deviation-message | publish with deviation and unsupported failures | Publishes with a deviation and externally documented failure handling | none | none |

## Workflows

none

> docai-identity: set_id: b32:4hnajef3lrwaepblvktoozjfe4 | projection_id: b32:73pzrrkdwiwoscvbeu52szf3bu | set_digest: sha256:e1da0490bb5c6c023c2baaa6e76525272f1c8ad4bfcc8affdf3551393598bc03 | projection_digest: sha256:fedf98c543b22ce90aa1253ba964bb0d431c92ee5149b2c773ac6e3b20d91613
