> docai-messaging: 1.0.0 | profile: compact | perspective: storefront-service | coverage: complete | knowledge: complete | source_refs: complete-contexts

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

> docai-identity: set_id: b32:2m6felo27by4ilkoszko75d54m | projection_id: b32:dc5xvbi44dtbngcpfoyfgzsda4
