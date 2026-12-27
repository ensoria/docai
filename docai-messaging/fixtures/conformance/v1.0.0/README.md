# DocAI Messaging v1.0.0-rc.1

Publication label `v1.0.0-rc.1` identifies the review snapshot. Document metadata uses `1.0.0`. The [projection manifest](source/projection-input-manifest.json) binds the four reviewed source inputs, publication scope `docai-messaging-conformance` version `1.0.0`, the direct JSON wire and AsyncAPI schema rules `docai-messaging-1.0.0`, and the existing fixture-specific adapters.

## Review scope

The full and compact roots each contain 17 paths. The [compatibility manifest](compatibility/cases.json) pins their 39 document and source files. Its 44 cases cover first-1.x reader behavior and the 1.0.0 logical Headers uniqueness rule. The reader fixtures use synthetic 1.1.0 inputs with a 1.0.0 reader. They check the metadata and exact-column table boundaries in isolation. A later published minor must supply its own producer and declared-version ordering tests.

The Headers fixtures use task-scoped mutations on the stamped roots. They test primary SEND and RECEIVE, Reply, common and inline failure shapes, and compact reconstruction. Equal and conflicting duplicate rows are rejected. Different tables, case-distinct names and distinct Unicode sequences are accepted.

## Verification

Run from the repository root.

```sh
node docai-messaging/tools/check-complete-fixtures.mjs docai-messaging/fixtures/release-candidates/v1.0.0-rc.1
node --test docai-messaging/tools/tests/first-1x.test.mjs
```

## Corpus and review

The [Core corpus](core/README.md) contains 264 cases. The [complete corpus](cases.json) contains 938 cases. The [coverage inventory](COVERAGE.md) maps the applicable requirements to those cases and the 44 compatibility witnesses. The [token evidence](TOKEN-EVIDENCE.md) records the 1.0.0 measurements. The [source matrix](SOURCE-TRACEABILITY.md), [semantic drift audit](SEMANTIC-DRIFT-AUDIT.md) and [review log](REVIEW.md) document the review scope.

The [conformance inventory](CONFORMANCE.json) binds the corpus files by SHA-256. Run the full check from the repository root.

```sh
node docai-messaging/tools/check-conformance-fixtures.mjs docai-messaging/fixtures/release-candidates/v1.0.0-rc.1
```

Publication depends on the completed RC review and stable freeze.
