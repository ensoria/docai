> docai-messaging: 1.0.0 | profile: full | perspective: storefront-service | coverage: complete | knowledge: complete | source_refs: all

# Messaging Index

## Sources

| ID | Kind | Specification | API | Contract version | Location | Revision |
|---|---|---|---|---|---|---|
| storefront-asyncapi-3.1.0 | asyncapi | AsyncAPI 3.1.0 | urn:example:storefront-order-messaging | 1.0.0 | storefront.asyncapi.json | 1.0.0 |
| storefront-behavior | behavior-configuration | none | none | none | storefront-behavior.json | fixture-1 |

## Operations

### channels/orders.md

| Action | Channel | Operation | Message | Task | Summary | Required context | Supplemental context |
|---|---|---|---|---|---|---|---|
| RECEIVE | orders.events | receiveOrderCreated | OrderCreated | update storefront order state | Update storefront state after an order is created. | none | none |
| SEND | orders.commands | sendCreateOrder | CreateOrder; reply:OrderAccepted | submit an order | Submit an order and receive its acceptance reply. | none | none |

## Workflows

none

> docai-identity: set_id: b32:ad6czixgjxw6et53q4nhryyulq | projection_id: b32:73pzrrkdwiwoscvbeu52szf3bu | set_digest: sha256:00fc2ca2e64dede24fbb871a78e3145c82804533f3f97eadc30d11a30db67cd8 | projection_digest: sha256:fedf98c543b22ce90aa1253ba964bb0d431c92ee5149b2c773ac6e3b20d91613
