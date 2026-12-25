> docai-messaging: 1.0.0 | profile: full | perspective: storefront | coverage: requires-source | knowledge: complete | source_refs: all

## SEND orders.commands (create-order)

Documents the selected messaging operation.

### Behavior

- side_effects: none
- idempotency: none
- preconditions: none
- authorization: none
- delivery: none
- ordering: none

### Operation Bindings

none

### Channel

- Parameters: none
- Bindings: none

### Message create-order

#### Headers

none

#### Bindings

none

#### Payload

**payload_required**: yes

**media_type**: application/json

**payload_nullable**: no

```json
{"id":"3d594650-3436-4b4a-94fe-20b3d73b2daf"}
```

| Field | Type | Required | Nullable | Constraints / Meaning |
|---|---|---|---|---|
| id | string | yes | no | `format="uuid"`; Order identifier |

### Reply

none

### Failure Handling

| Failure | Signal | Condition | Action |
|---|---|---|---|
| dead-letter | common:dead-letter | Delivery retries are exhausted | Inspect the failed state and escalate without retrying the message |
| encoded | inline:encoded-inline | An encoded failure signal is received | Preserve the unresolved state and escalate without retrying the message |

**message_shape**: encoded-inline

**unsupported**: replaces failure shape encoded-inline: encoded inline failure source.json#/failures/inline

### Related

none

> docai-identity: set_id: b32:4hnajef3lrwaepblvktoozjfe4 | projection_id: b32:73pzrrkdwiwoscvbeu52szf3bu
