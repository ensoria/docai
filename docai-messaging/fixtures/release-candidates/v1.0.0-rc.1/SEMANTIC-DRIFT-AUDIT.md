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

The identity-only differences require no resubmission of the unchanged document content. The new Headers requirement and reader policy require their own review. The corpus migration, token recount and independent release review remain open.
