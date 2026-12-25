# v1.0.0-rc.1 semantic drift audit

## Complete candidate document and source comparison

The comparison uses `complete-candidates/v0.17.1` at `263085c` as the baseline. The 17 full paths, 17 compact paths and five source paths match the baseline inventory. All 39 SHA-256 values match the [RC compatibility manifest](compatibility/cases.json).

| Domain | Observed change | Review disposition |
|---|---|---|
| Headings, markers, tables, examples and prose | Exact UTF-8 byte equality after excluding the opening version and identity trailers in each of the 34 files | Existing document facts carry forward. |
| Source facts | All four source files match byte for byte. | The source-aware checker re-evaluated the RC pair against these sources. |
| Projection manifest | The specification version, publication scope ID, JSON wire rule and AsyncAPI schema rule changed. | Review the versioned adapter bindings and regenerate the projection identity. |
| Opening metadata and identity trailers | The opening version is `1.0.0`. Both profiles share the new projection identity and have distinct set identities. | Explicit-manifest restamping and subsequent dry runs verify the new identity. |
| Headers contract | §4.1 requires unique logical Name cells per table from 1.0.0. | Re-evaluate this semantic change with the new versioned witnesses. |
| Reader compatibility | The first-1.x reader tests use synthetic newer-minor inputs. | Review the §3.1 boundaries independently of the ordinary document-set checker. |

The identity-only differences require no resubmission of the unchanged document content. The new Headers requirement and reader policy require their own review. The separate 1.0.0 compatibility corpus verifies both changes.

## Core and focused migration

The three Core full-profile documents match the earlier 0.17.1 Core after excluding the opening version and final identity trailers. The two authoritative Core inputs are byte-identical. Core uses its own projection manifest under `core/source/` and the synthetic Source Shard controls use an independent manifest under `core/evaluations/source-shards/`. Each was explicitly supplied during restamping.

The 264 Core and 938 complete case IDs, expected outcomes and primary rule IDs carry forward. The versioned inputs and assertions use the new identities. Task-scoped mutations retain their original validation boundary. The digest-only profile mismatch changes the final hexadecimal digit of the RC projection digest so its short ID still matches. The mixed-version Core input uses a 1.0.1 stamp among 1.0.0 files. The hypothetical canonical behavior change uses 2.0.0 as its target major. These fixtures test version and identity differences independently of source meaning.

## Measurement changes

The 25 complete tasks and two Core controls were remeasured from their new document bytes. The baseline totals remained identical for the 25 complete tasks. The combined p50 / p95 / maximum values for full are 4813 / 5208 / 5226 and for compact are 4767 / 5300 / 5586. The [measurement artifact](TOKEN-EVIDENCE.md) records each task, fallback cost and regression. Recounting is required because the version and identity bytes participate in model input even when the client-facing contract stays the same.
