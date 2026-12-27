# DocAI Messaging changelog

## v1.0.0

The first stable contract covers Compatibility Core and the complete generator surface. The [conformance corpus](fixtures/conformance/v1.0.0/) preserves the reviewed v1.0.0-rc.1 snapshot. Its document metadata declares `1.0.0`.

- The complete surface covers full and compact profiles, workflows, Reference Material, convention selection, sharded routing, non-JSON representations and polymorphic variants.
- Each logical Headers table requires unique Name cells after ASCII-space trimming and table-level pipe decoding. The rule includes Reply and failure shapes and applies after compact reconstruction. Different tables may reuse names.
- The first 1.x reader corpus tests future-minor metadata and exact-column table boundaries with synthetic inputs. The pre-1.0 reader contract retains its explicit minor-version support rule.
- The release binds the publication scope `docai-messaging-conformance` version `1.0.0` and the direct JSON wire and AsyncAPI schema rules `docai-messaging-1.0.0`.
- The [measurement record](fixtures/conformance/v1.0.0/TOKEN-EVIDENCE.md) covers 25 tasks and two separate Core controls. Compact increased total task input in 12 of the 25 comparisons with full.

The [0.17.1 Core](fixtures/core/v0.17.1/) and [complete candidate](fixtures/complete-candidates/v0.17.1/) retain their original expectations.
