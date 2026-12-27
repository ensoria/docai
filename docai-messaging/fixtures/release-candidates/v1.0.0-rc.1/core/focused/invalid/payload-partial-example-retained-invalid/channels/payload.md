> docai-messaging: 1.0.0 | profile: full | perspective: storefront | coverage: complete | knowledge: requires-input | source_refs: all

## SEND orders.commands (send-order)

Sends an order command while exposing one invalid payload unknown boundary.

### Behavior

- side_effects: dispatches the order command
- idempotency: reuse the order identifier when resending
- preconditions: the order is ready to dispatch
- authorization: producer credentials permit command publishing
- delivery: at-least-once -- retry ambiguous publishes with the same order identifier
- ordering: preserve order per order identifier

### Operation Bindings

none

### Channel

- Parameters: none
- Bindings: none

### Message order-command

- Headers: none
- Bindings: none
#### Payload

**payload_required**: yes
**media_type**: application/json
**payload_nullable**: no
```json
{"id":"ord_01HXYZ"}
```
| Field | Type | Required | Nullable | Constraints / Meaning |
|---|---|---|---|---|
| id | string | yes | no | Stable order identifier |
**unknown**: additional unnamed field requires the complete order schema at source-a

### Reply

none

### Failure Handling

none

### Related

none

> docai-identity: set_id: b32:4hnajef3lrwaepblvktoozjfe4 | projection_id: b32:73pzrrkdwiwoscvbeu52szf3bu
