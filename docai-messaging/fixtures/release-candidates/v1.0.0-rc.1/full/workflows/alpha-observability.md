> docai-messaging: 1.0.0 | profile: full | perspective: storefront-service | coverage: complete | knowledge: complete | source_refs: complete-contexts

# Alpha observability guidance

Record synthetic trace evidence for alpha delivery.

## Preconditions

- Caller-local synthetic trace collection is enabled

## Steps

1. SEND a.events (a-operation) -- record the synthetic trace identifier

## State Transitions

| From | Trigger | To |
|---|---|---|
| trace.pending | SEND a.events (a-operation) | trace.recorded |

## Failure and Recovery

- On timeout, repeat trace collection with the same synthetic identifier

> docai-identity: set_id: b32:5kwz67dye4x3teftwfrgjuj5ly | projection_id: b32:dc5xvbi44dtbngcpfoyfgzsda4
