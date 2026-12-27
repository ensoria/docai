> docai-messaging: 1.0.0 | profile: full | perspective: storefront | coverage: complete | knowledge: complete | source_refs: all

## SEND requests.correlation (request)

Sends a request and receives a reply with an invalid correlation value.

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

- channel: replies.correlation
- correlation: none
- timeout: 30 seconds -- report the request as unresolved

#### Channel

- Parameters: none
- Bindings: none

#### Message request-reply

- Headers: none
- Bindings: none
##### Payload

none

### Failure Handling

none

### Related

none

> docai-identity: set_id: b32:4hnajef3lrwaepblvktoozjfe4 | projection_id: b32:73pzrrkdwiwoscvbeu52szf3bu
