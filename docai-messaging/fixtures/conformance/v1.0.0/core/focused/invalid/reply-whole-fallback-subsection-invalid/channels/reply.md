> docai-messaging: 1.0.0 | profile: full | perspective: storefront | coverage: complete | knowledge: requires-input | source_refs: all

## SEND requests.unknown (request)

Sends a request while reply selection remains unresolved.

### Behavior

- side_effects: dispatches the request
- idempotency: reuse the request identifier when resending
- preconditions: the request is ready to dispatch
- authorization: producer credentials permit request publishing
- delivery: at-least-once -- retry ambiguous publishes with the same request identifier
- ordering: preserve order per request identifier

### Operation Bindings

none

### Channel

- Parameters: none
- Bindings: none

### Message request-message

- Headers: none
- Bindings: none
#### Payload

none

### Reply

unknown
**unknown**: reply message set requires the authoritative reply selection at source-a

#### Channel

- Parameters: none
- Bindings: none

### Failure Handling

none

### Related

none

> docai-identity: set_id: b32:4hnajef3lrwaepblvktoozjfe4 | projection_id: b32:73pzrrkdwiwoscvbeu52szf3bu
