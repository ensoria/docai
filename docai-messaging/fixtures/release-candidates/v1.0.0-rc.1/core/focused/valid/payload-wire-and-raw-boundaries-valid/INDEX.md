> docai-messaging: 1.0.0 | profile: full | perspective: storefront | coverage: requires-source | knowledge: complete | source_refs: all

# Messaging Index

## Sources

| ID | Kind | Specification | API | Contract version | Location | Revision |
|---|---|---|---|---|---|---|
| source-a | pass-through | none | none | none | source.md | none |

## Operations

### channels/wire.md

| Action | Channel | Operation | Message | Task | Summary | Required context | Supplemental context |
|---|---|---|---|---|---|---|---|
| SEND | wire.a.json | direct-json | direct-json-message | send JSON | Sends a directly supported JSON representation with mapped logical headers | none | none |
| SEND | wire.b.vendor-json | direct-vendor-json | direct-vendor-json-message | send vendor JSON | Sends a parameterless structured-suffix JSON representation | none | none |
| SEND | wire.c.parameterized | parameterized-json | parameterized-json-message | report unsupported parameterized JSON | Preserves the unavailable exact parameterized wire adapter boundary | none | none |
| SEND | wire.d.xml | unregistered-xml | unregistered-xml-message | report unsupported XML | Preserves the unavailable unregistered XML wire adapter boundary | none | none |
| SEND | wire.e.binary | opaque-binary | opaque-binary-message | send opaque bytes | Sends an authoritatively opaque binary representation | none | none |

## Workflows

none

> docai-identity: set_id: b32:4hnajef3lrwaepblvktoozjfe4 | projection_id: b32:73pzrrkdwiwoscvbeu52szf3bu | set_digest: sha256:e1da0490bb5c6c023c2baaa6e76525272f1c8ad4bfcc8affdf3551393598bc03 | projection_digest: sha256:fedf98c543b22ce90aa1253ba964bb0d431c92ee5149b2c773ac6e3b20d91613

