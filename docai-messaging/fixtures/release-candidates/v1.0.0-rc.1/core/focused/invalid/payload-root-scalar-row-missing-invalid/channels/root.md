> docai-messaging: 1.0.0 | profile: full | perspective: storefront | coverage: complete | knowledge: complete | source_refs: all

## SEND roots.scalar (root-payload)

Sends a scalar root payload while omitting its mandatory dollar row.

### Behavior

- side_effects: dispatches the root payload
- idempotency: reuse the payload identifier when resending
- preconditions: the payload is ready to dispatch
- authorization: producer credentials permit payload publishing
- delivery: at-least-once -- retry ambiguous publishes with the same payload identifier
- ordering: preserve order per payload identifier

### Operation Bindings

none

### Channel

- Parameters: none
- Bindings: none

### Message root-message

- Headers: none
- Bindings: none
#### Payload

**payload_required**: yes
**media_type**: application/json
**payload_nullable**: no
```json
"root_01HXYZ"
```
| Field | Type | Required | Nullable | Constraints / Meaning |
|---|---|---|---|---|
| value | string | no | no | Unused named field |

### Reply

none

### Failure Handling

none

### Related

none

> docai-identity: set_id: b32:4hnajef3lrwaepblvktoozjfe4 | projection_id: b32:73pzrrkdwiwoscvbeu52szf3bu
