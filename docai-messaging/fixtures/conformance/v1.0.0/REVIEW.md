# v1.0.0-rc.1 review

## Independent source review

The reviewer compared the three Core documents and both 17-file Complete profiles against their respective inputs. All six authoritative files matched the 0.17.1 inputs byte for byte. The reviewer independently computed the projection and set digests and short IDs and checked the publication binding and both 39-file base inventories.

The storefront checks included source rows, routing, purposes, labels, the fifteen convention sections, authorization, delivery, Reply, failures, schemas, Headers and payload examples. The Core source supplies schema constraints and behavior for the field meanings. Complete also provides explicit descriptions, which matched the published cells.

The Complete review covered eleven operations, five Workflows, Reference Material, context selection, convention dependencies, shard placement and summaries, source attribution, CSV, JSON, raw and both variant forms. Compact reconstruction preserved the selected facts. Each logical Headers table had unique names. The [source matrix](SOURCE-TRACEABILITY.md) and [drift audit](SEMANTIC-DRIFT-AUDIT.md) record the scope and comparison.

## Independent corpus and checker review

The reviewer compared the 264 Core and 938 Complete case declarations and the 38 Complete facet declarations with the previous corpus. The review found missing checks for the Core projection binding and the Complete publication scope. The checker now verifies both against the 1.0.0 release contract. Regression tests demonstrate that a repinned Core manifest with a different projection and a matrix missing the last Core row are rejected.

The compatibility inventory covers 13 metadata, 12 exact-column and 19 Headers cases. The 1.1.0 examples exercise a 1.0.0 reader. The explicit reader version controls future-minor handling. The [measurement record](TOKEN-EVIDENCE.md) documents the pinned recount and the separate offline checks.

## Disposition

| Category | Open | Finding |
|---|---:|---|
| Blocker | 0 | The reviewed corpus preserves the selected source contracts. The integration fixes bind the versioned evidence to those contracts. |
| Wording issue | 0 | The Core guide points to this review. The coverage and attribution descriptions reflect the RC evidence. |
| Future backlog | 1 | Add literal derived-outcome assertions to the seven original adapter-negative recipes in a future corpus. Their current case identities and primary diagnostics are checked. |
| Open question | 0 | The version, publication scope and reader boundary are explicit. |

The integration review took place while assembling the initial RC. The final case expectations and normative behavior match the reviewed 1.0.0 contract. The checker changes enforce the existing release bindings. Future changes to meaning, case expectations or checker behavior require another RC review under §3.1. Stable publication requires a separate freeze decision.
