> docai-messaging: 1.0.0 | profile: full | perspective: storefront | coverage: complete | knowledge: complete | source_refs: all

# Messaging Index

## Sources

| ID | Kind | Specification | API | Contract version | Location | Revision |
|---|---|---|---|---|---|---|
| source-contract | pass-through | none | none | none | contract.json | none |
| source-routing | configuration | none | none | none | routing.json | none |
| source-unrelated | pass-through | none | none | none | unrelated.json | none |

## Operations

### channels/inventory.md

| Action | Channel | Operation | Message | Task | Summary | Required context | Supplemental context |
|---|---|---|---|---|---|---|---|
| RECEIVE | inventory.events | inventory-changed | inventory-changed | update inventory | Applies an inventory state change | none | none |

### channels/orders.md

| Action | Channel | Operation | Message | Task | Summary | Required context | Supplemental context |
|---|---|---|---|---|---|---|---|
| SEND | orders.commands | create-order | create-order | create order | Publishes an order creation command | none | none |

## Workflows

none

> docai-identity: set_id: b32:fauwrpgjjdude52wluiaa7dnse | projection_id: b32:73pzrrkdwiwoscvbeu52szf3bu | set_digest: sha256:282968bcc948e83277565d10007c6d918e65be709a53b8f7a662674da7413c7c | projection_digest: sha256:fedf98c543b22ce90aa1253ba964bb0d431c92ee5149b2c773ac6e3b20d91613
